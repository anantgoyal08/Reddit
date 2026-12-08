import { redis } from '@devvit/web/server';
import type {
  ChallengeQuestion,
  CommunityVoteChoice,
  CommunityVoteResultsResponse,
  CommunityVoteStateResponse,
  DailyChallengeResponse,
} from '../../shared/api';
import { recordVoteAtomically } from './voteTransaction';
import { summarizeVoteCounts } from './voteMath';

const BALLOT_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

type VoteRecordResult =
  | { status: 'recorded' }
  | { status: 'duplicate' }
  | { status: 'closed' }
  | { status: 'busy' };

const ballotKey = (date: string, questionId: string, userId: string): string =>
  `karma-clash:ballot:${date}:${questionId}:${userId}`;

const totalsKey = (date: string, questionId: string): string =>
  `karma-clash:vote-totals:${date}:${questionId}`;

export const getPlayerCommunityVotes = async (
  challenge: DailyChallengeResponse,
  userId: string
): Promise<CommunityVoteStateResponse> => {
  const entries = await Promise.all(
    challenge.questions.map(async (question) => {
      const choice = await redis.get(
        ballotKey(challenge.date, question.id, userId)
      );
      if (choice === undefined) return undefined;
      if (choice !== 'upvote' && choice !== 'downvote') {
        throw new Error(`Invalid stored vote for question ${question.id}`);
      }
      const entry: [string, CommunityVoteChoice] = [question.id, choice];
      return entry;
    })
  );

  return {
    challengeId: challenge.id,
    date: challenge.date,
    votes: Object.fromEntries(entries.filter((entry) => entry !== undefined)),
  };
};

export const submitCommunityVote = async (
  challenge: DailyChallengeResponse,
  question: ChallengeQuestion,
  userId: string,
  choice: CommunityVoteChoice,
  now: Date = new Date()
): Promise<VoteRecordResult> => {
  const startsAt = Date.parse(question.votingStartsAt);
  const endsAt = Date.parse(question.votingEndsAt);
  const currentTime = now.getTime();
  if (currentTime < startsAt || currentTime >= endsAt) {
    return { status: 'closed' };
  }

  const userBallotKey = ballotKey(challenge.date, question.id, userId);
  const questionTotalsKey = totalsKey(challenge.date, question.id);
  const ballotExpiresInSeconds = Math.max(
    1,
    Math.ceil((endsAt + BALLOT_RETENTION_MS - currentTime) / 1000)
  );

  const status = await recordVoteAtomically(
    redis,
    userBallotKey,
    questionTotalsKey,
    choice,
    ballotExpiresInSeconds
  );
  return { status };
};

const parseVoteCount = (value: string | undefined, field: string): number => {
  if (value === undefined) return 0;
  const count = Number(value);
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new Error(`Invalid stored vote total for ${field}`);
  }
  return count;
};

const summarizeQuestion = async (
  challenge: DailyChallengeResponse,
  question: ChallengeQuestion
) => {
  const totals = await redis.hGetAll(totalsKey(challenge.date, question.id));
  const upvoteCount = parseVoteCount(totals.upvote, `${question.id} upvotes`);
  const downvoteCount = parseVoteCount(
    totals.downvote,
    `${question.id} downvotes`
  );
  return summarizeVoteCounts(question, upvoteCount, downvoteCount);
};

export const getCommunityVoteResults = async (
  challenge: DailyChallengeResponse
): Promise<CommunityVoteResultsResponse> => ({
  challengeId: challenge.id,
  date: challenge.date,
  questions: await Promise.all(
    challenge.questions.map((question) =>
      summarizeQuestion(challenge, question)
    )
  ),
});

import { redis } from '@devvit/web/server';
import {
  isPredictionScoreResponse,
  type ChallengeQuestion,
  type CommunityVoteChoice,
  type DailyChallengeResponse,
  type PredictionScoreResponse,
  type PredictionStateResponse,
} from '../../shared/api';
import { getCommunityVoteResults } from './votes';
import { calculatePredictionScore } from './predictionMath';
import { recordOnceAtomically } from './predictionTransaction';
import { predictionScoreKey, recordScoredGame } from './progress';

const PREDICTION_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

const predictionKey = (
  date: string,
  questionId: string,
  userId: string
): string => `karma-clash:prediction:${date}:${questionId}:${userId}`;

const readStoredScore = async (
  date: string,
  userId: string
): Promise<PredictionScoreResponse | undefined> => {
  const storedScore = await redis.get(predictionScoreKey(date, userId));
  if (storedScore === undefined) return undefined;

  let parsedScore: unknown;
  try {
    parsedScore = JSON.parse(storedScore);
  } catch {
    throw new Error(`Invalid stored score for challenge ${date}`);
  }
  if (!isPredictionScoreResponse(parsedScore) || parsedScore.date !== date) {
    throw new Error(`Invalid stored score for challenge ${date}`);
  }
  return parsedScore;
};

export const getPlayerPredictions = async (
  challenge: DailyChallengeResponse,
  userId: string
): Promise<PredictionStateResponse> => {
  const entries = await Promise.all(
    challenge.questions.map(async (question) => {
      const prediction = await redis.get(
        predictionKey(challenge.date, question.id, userId)
      );
      if (prediction === undefined) return undefined;
      if (prediction !== 'upvote' && prediction !== 'downvote') {
        throw new Error(
          `Invalid stored prediction for question ${question.id}`
        );
      }
      const entry: [string, CommunityVoteChoice] = [question.id, prediction];
      return entry;
    })
  );

  return {
    challengeId: challenge.id,
    date: challenge.date,
    predictions: Object.fromEntries(
      entries.filter((entry) => entry !== undefined)
    ),
    score: (await readStoredScore(challenge.date, userId)) ?? null,
  };
};

export const submitPrediction = async (
  challenge: DailyChallengeResponse,
  question: ChallengeQuestion,
  userId: string,
  choice: CommunityVoteChoice,
  now: Date = new Date()
): Promise<'recorded' | 'duplicate' | 'closed' | 'busy'> => {
  const currentTime = now.getTime();
  if (
    currentTime < Date.parse(question.votingStartsAt) ||
    currentTime >= Date.parse(question.votingEndsAt)
  ) {
    return 'closed';
  }

  const ttlSeconds = Math.max(
    1,
    Math.ceil(
      (Date.parse(question.votingEndsAt) +
        PREDICTION_RETENTION_MS -
        currentTime) /
        1000
    )
  );
  return recordOnceAtomically(
    redis,
    predictionKey(challenge.date, question.id, userId),
    choice,
    ttlSeconds
  );
};

export const scorePlayerPredictions = async (
  challenge: DailyChallengeResponse,
  userId: string,
  username: string,
  now: Date = new Date()
): Promise<PredictionScoreResponse | 'closed' | 'incomplete' | 'busy'> => {
  const previousScore = await readStoredScore(challenge.date, userId);
  if (now.getTime() < Date.parse(challenge.votingEndsAt)) return 'closed';

  let score = previousScore;
  if (!score) {
    const state = await getPlayerPredictions(challenge, userId);
    if (Object.keys(state.predictions).length !== challenge.questions.length) {
      return 'incomplete';
    }

    score = calculatePredictionScore(
      await getCommunityVoteResults(challenge),
      state.predictions
    );
  }

  const committed = await recordScoredGame(redis, userId, username, score);
  return committed.status === 'busy' ? 'busy' : committed.score;
};

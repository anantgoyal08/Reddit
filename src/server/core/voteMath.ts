import type {
  ChallengeQuestion,
  CommunityVoteResultQuestion,
} from '../../shared/api';

export const summarizeVoteCounts = (
  question: Pick<ChallengeQuestion, 'id' | 'statement'>,
  upvoteCount: number,
  downvoteCount: number
): CommunityVoteResultQuestion => {
  if (
    !Number.isSafeInteger(upvoteCount) ||
    upvoteCount < 0 ||
    !Number.isSafeInteger(downvoteCount) ||
    downvoteCount < 0
  ) {
    throw new Error('Vote totals must be non-negative whole numbers.');
  }

  const totalVotes = upvoteCount + downvoteCount;
  const upvotePercent =
    totalVotes === 0
      ? null
      : Math.round((upvoteCount / totalVotes) * 1000) / 10;

  return {
    questionId: question.id,
    statement: question.statement,
    upvoteCount,
    downvoteCount,
    totalVotes,
    upvotePercent,
    downvotePercent: upvotePercent === null ? null : 100 - upvotePercent,
    winningChoice:
      upvoteCount === downvoteCount
        ? null
        : upvoteCount > downvoteCount
          ? 'upvote'
          : 'downvote',
  };
};

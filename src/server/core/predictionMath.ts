import type {
  CommunityVoteChoice,
  CommunityVoteResultsResponse,
  PredictionScoreResponse,
} from '../../shared/api';

export const calculatePredictionScore = (
  results: CommunityVoteResultsResponse,
  predictions: Record<string, CommunityVoteChoice>
): PredictionScoreResponse => {
  if (
    results.questions.length !== 5 ||
    results.questions.some((question) => !predictions[question.questionId])
  ) {
    throw new Error('All five predictions are required to calculate a score.');
  }

  const questions = results.questions.map((result) => {
    const prediction = predictions[result.questionId];
    if (!prediction) {
      throw new Error(`Missing prediction for question ${result.questionId}`);
    }

    const isCorrect =
      result.winningChoice === null
        ? null
        : prediction === result.winningChoice;

    return {
      ...result,
      prediction,
      isCorrect,
      pointsEarned: isCorrect === true ? 100 : 0,
    };
  });
  const correctCount = questions.filter(
    (question) => question.isCorrect === true
  ).length;
  const basePoints = questions.reduce(
    (total, question) => total + question.pointsEarned,
    0
  );
  const perfectBonus = correctCount === 5 ? 200 : 0;

  return {
    status: 'scored',
    challengeId: results.challengeId,
    date: results.date,
    questions,
    correctCount,
    basePoints,
    perfectBonus,
    totalPoints: basePoints + perfectBonus,
  };
};

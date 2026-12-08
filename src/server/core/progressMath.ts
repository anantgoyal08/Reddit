import type {
  PredictionScoreResponse,
  PlayerStatsResponse,
  StreakBadge,
} from '../../shared/api';

export type PlayerProgress = {
  username: string;
  totalPoints: number;
  correctPredictions: number;
  decisivePredictions: number;
  currentStreak: number;
  longestStreak: number;
  completedGames: number;
  lastCompletedDate: string | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;

export const isValidUtcDate = (value: string): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(`${value}T00:00:00.000Z`)) &&
  new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value;

export const emptyProgress = (username: string): PlayerProgress => ({
  username,
  totalPoints: 0,
  correctPredictions: 0,
  decisivePredictions: 0,
  currentStreak: 0,
  longestStreak: 0,
  completedGames: 0,
  lastCompletedDate: null,
});

const dateDifference = (laterDate: string, earlierDate: string): number =>
  (Date.parse(`${laterDate}T00:00:00.000Z`) -
    Date.parse(`${earlierDate}T00:00:00.000Z`)) /
  DAY_MS;

export const applyCompletedGame = (
  current: PlayerProgress,
  score: PredictionScoreResponse,
  username: string
): PlayerProgress => {
  const newLastDate =
    current.lastCompletedDate === null ||
    score.date > current.lastCompletedDate;
  const currentStreak = newLastDate
    ? current.lastCompletedDate &&
      dateDifference(score.date, current.lastCompletedDate) === 1
      ? current.currentStreak + 1
      : 1
    : current.currentStreak;
  const eligibleCount = score.questions.filter(
    (question) => question.winningChoice !== null
  ).length;
  const correctCount = score.questions.filter(
    (question) => question.isCorrect === true
  ).length;

  return {
    username,
    totalPoints: current.totalPoints + score.totalPoints,
    correctPredictions: current.correctPredictions + correctCount,
    decisivePredictions: current.decisivePredictions + eligibleCount,
    currentStreak,
    longestStreak: Math.max(current.longestStreak, currentStreak),
    completedGames: current.completedGames + 1,
    lastCompletedDate: newLastDate ? score.date : current.lastCompletedDate,
  };
};

const badgesFor = (longestStreak: number): StreakBadge[] =>
  ([3, 7, 30] as const).filter((milestone) => longestStreak >= milestone);

export const toPlayerStatsResponse = (
  progress: PlayerProgress,
  username = progress.username,
  asOfDate = new Date().toISOString().slice(0, 10)
): PlayerStatsResponse => ({
  username,
  totalPoints: progress.totalPoints,
  correctPredictions: progress.correctPredictions,
  decisivePredictions: progress.decisivePredictions,
  accuracy:
    progress.decisivePredictions === 0
      ? null
      : Math.round(
          (progress.correctPredictions / progress.decisivePredictions) * 1000
        ) / 10,
  currentStreak:
    progress.lastCompletedDate &&
    dateDifference(asOfDate, progress.lastCompletedDate) > 1
      ? 0
      : progress.currentStreak,
  longestStreak: progress.longestStreak,
  completedGames: progress.completedGames,
  badges: badgesFor(progress.longestStreak),
});

export const getUtcWeekStart = (date: string): string => {
  if (!isValidUtcDate(date)) {
    throw new Error('A valid UTC date is required.');
  }
  const weekStart = new Date(`${date}T00:00:00.000Z`);
  const daysSinceMonday = (weekStart.getUTCDay() + 6) % 7;
  weekStart.setUTCDate(weekStart.getUTCDate() - daysSinceMonday);
  return weekStart.toISOString().slice(0, 10);
};

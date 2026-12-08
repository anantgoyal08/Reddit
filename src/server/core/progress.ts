import { redis } from '@devvit/web/server';
import {
  isPredictionScoreResponse,
  type LeaderboardEntry,
  type LeaderboardPeriod,
  type LeaderboardResponse,
  type PlayerStatsResponse,
  type PredictionScoreResponse,
} from '../../shared/api';
import {
  applyCompletedGame,
  emptyProgress,
  getUtcWeekStart,
  isValidUtcDate,
  toPlayerStatsResponse,
  type PlayerProgress,
} from './progressMath';

type ProgressTransaction = {
  multi(): Promise<unknown>;
  set(key: string, value: string): Promise<unknown>;
  zIncrBy(key: string, member: string, value: number): Promise<unknown>;
  expire(key: string, seconds: number): Promise<unknown>;
  exec(): Promise<unknown[] | null>;
  discard(): Promise<unknown>;
  unwatch(): Promise<unknown>;
};

type ProgressStore = {
  get(key: string): Promise<string | undefined>;
  watch(...keys: string[]): Promise<ProgressTransaction>;
};

type ScoreCommitResult =
  | { status: 'recorded' | 'duplicate'; score: PredictionScoreResponse }
  | { status: 'busy' };

const DAILY_RETENTION_SECONDS = 90 * 24 * 60 * 60;
const WEEKLY_RETENTION_SECONDS = 400 * 24 * 60 * 60;

const profileKey = (userId: string): string =>
  `karma-clash:player-progress:${userId}`;

export const predictionScoreKey = (date: string, userId: string): string =>
  `karma-clash:score:${date}:${userId}`;

const indexedScoreKey = (date: string, userId: string): string =>
  `karma-clash:score-indexed:${date}:${userId}`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isPlayerProgress = (value: unknown): value is PlayerProgress => {
  if (!isRecord(value)) return false;
  const record = value;
  return (
    typeof record.username === 'string' &&
    record.username.length > 0 &&
    Number.isSafeInteger(record.totalPoints) &&
    Number(record.totalPoints) >= 0 &&
    Number.isSafeInteger(record.correctPredictions) &&
    Number(record.correctPredictions) >= 0 &&
    Number.isSafeInteger(record.decisivePredictions) &&
    Number(record.decisivePredictions) >= 0 &&
    Number.isSafeInteger(record.currentStreak) &&
    Number(record.currentStreak) >= 0 &&
    Number.isSafeInteger(record.longestStreak) &&
    Number(record.longestStreak) >= 0 &&
    Number.isSafeInteger(record.completedGames) &&
    Number(record.completedGames) >= 0 &&
    (record.lastCompletedDate === null ||
      (typeof record.lastCompletedDate === 'string' &&
        isValidUtcDate(record.lastCompletedDate)))
  );
};

const readProgress = async (
  userId: string
): Promise<PlayerProgress | undefined> => {
  const stored = await redis.get(profileKey(userId));
  if (stored === undefined) return undefined;

  let parsed: unknown;
  try {
    parsed = JSON.parse(stored);
  } catch {
    throw new Error(`Invalid stored player progress for ${userId}`);
  }
  if (!isPlayerProgress(parsed)) {
    throw new Error(`Invalid stored player progress for ${userId}`);
  }
  return parsed;
};

const parseStoredScore = (
  raw: string | undefined,
  date: string
): PredictionScoreResponse | undefined => {
  if (raw === undefined) return undefined;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(`Invalid stored score for challenge ${date}`);
  }
  if (!isPredictionScoreResponse(parsed) || parsed.date !== date) {
    throw new Error(`Invalid stored score for challenge ${date}`);
  }
  return parsed;
};

export const recordScoredGame = async (
  store: ProgressStore,
  userId: string,
  username: string,
  candidateScore: PredictionScoreResponse,
  maxAttempts = 5
): Promise<ScoreCommitResult> => {
  const scoreKey = predictionScoreKey(candidateScore.date, userId);
  const indexKey = indexedScoreKey(candidateScore.date, userId);
  const statsKey = profileKey(userId);
  const weeklyKey = `karma-clash:leaderboard:weekly:${getUtcWeekStart(candidateScore.date)}`;
  const dailyKey = `karma-clash:leaderboard:daily:${candidateScore.date}`;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const transaction = await store.watch(scoreKey, indexKey, statsKey);
    let transactionStarted = false;
    let transactionFinished = false;

    try {
      const [storedScore, indexed, storedProgress] = await Promise.all([
        store.get(scoreKey),
        store.get(indexKey),
        store.get(statsKey),
      ]);
      const existingScore = parseStoredScore(storedScore, candidateScore.date);
      if (indexed !== undefined) {
        if (!existingScore) {
          throw new Error(
            `Indexed score is missing for ${candidateScore.date}`
          );
        }
        await transaction.unwatch();
        transactionFinished = true;
        return { status: 'duplicate', score: existingScore };
      }

      const score = existingScore ?? candidateScore;
      let progress = emptyProgress(username);
      if (storedProgress !== undefined) {
        let parsedProgress: unknown;
        try {
          parsedProgress = JSON.parse(storedProgress);
        } catch {
          throw new Error(`Invalid stored player progress for ${userId}`);
        }
        if (!isPlayerProgress(parsedProgress)) {
          throw new Error(`Invalid stored player progress for ${userId}`);
        }
        progress = parsedProgress;
      }
      const nextProgress = applyCompletedGame(progress, score, username);

      await transaction.multi();
      transactionStarted = true;
      if (storedScore === undefined) {
        await transaction.set(scoreKey, JSON.stringify(score));
      }
      await transaction.set(statsKey, JSON.stringify(nextProgress));
      await transaction.set(indexKey, '1');
      await transaction.zIncrBy(dailyKey, userId, score.totalPoints);
      await transaction.zIncrBy(weeklyKey, userId, score.totalPoints);
      await transaction.zIncrBy(
        'karma-clash:leaderboard:overall',
        userId,
        score.totalPoints
      );
      await transaction.expire(dailyKey, DAILY_RETENTION_SECONDS);
      await transaction.expire(weeklyKey, WEEKLY_RETENTION_SECONDS);

      const result = await transaction.exec();
      transactionFinished = true;
      if (result === null) continue;
      return { status: 'recorded', score };
    } finally {
      if (!transactionFinished) {
        if (transactionStarted) {
          await transaction.discard();
        } else {
          await transaction.unwatch();
        }
      }
    }
  }

  return { status: 'busy' };
};

export const getPlayerStats = async (
  userId: string,
  username: string
): Promise<PlayerStatsResponse> => {
  const progress = await readProgress(userId);
  return toPlayerStatsResponse(
    progress ?? emptyProgress(username),
    username,
    new Date().toISOString().slice(0, 10)
  );
};

const leaderboardKey = (
  period: LeaderboardPeriod,
  now: Date
): { key: string; periodStart: string | null } => {
  const date = now.toISOString().slice(0, 10);
  if (period === 'daily') {
    return {
      key: `karma-clash:leaderboard:daily:${date}`,
      periodStart: date,
    };
  }
  if (period === 'weekly') {
    const weekStart = getUtcWeekStart(date);
    return {
      key: `karma-clash:leaderboard:weekly:${weekStart}`,
      periodStart: weekStart,
    };
  }
  return {
    key: 'karma-clash:leaderboard:overall',
    periodStart: null,
  };
};

export const getLeaderboard = async (
  period: LeaderboardPeriod,
  limit = 10,
  now: Date = new Date()
): Promise<LeaderboardResponse> => {
  const { key, periodStart } = leaderboardKey(period, now);
  const rankedMembers = await redis.zRange(key, 0, limit - 1, {
    by: 'rank',
    reverse: true,
  });
  const entries = await Promise.all(
    rankedMembers.map(async (member, index): Promise<LeaderboardEntry> => {
      const progress = await readProgress(member.member);
      const stats = toPlayerStatsResponse(
        progress ?? emptyProgress('Reddit player'),
        undefined,
        now.toISOString().slice(0, 10)
      );
      return {
        rank: index + 1,
        username: stats.username,
        points: member.score,
        accuracy: stats.accuracy,
        currentStreak: stats.currentStreak,
      };
    })
  );

  return { period, periodStart, entries };
};

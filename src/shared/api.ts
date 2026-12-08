export type ChallengeQuestion = {
  id: string;
  category: string;
  statement: string;
  votingStartsAt: string;
  votingEndsAt: string;
};

export type DailyChallengeResponse = {
  id: string;
  date: string;
  votingStartsAt: string;
  votingEndsAt: string;
  questions: ChallengeQuestion[];
};

export type RedditPlayerResponse =
  | { authenticated: true; username: string }
  | { authenticated: false; username: null };

export type CommunityVoteChoice = 'upvote' | 'downvote';

export type CommunityVoteStateResponse = {
  challengeId: string;
  date: string;
  votes: Record<string, CommunityVoteChoice>;
};

export type CommunityVoteSubmissionRequest = {
  questionId: string;
  choice: CommunityVoteChoice;
};

export type CommunityVoteSubmissionResponse = {
  status: 'recorded';
  questionId: string;
  choice: CommunityVoteChoice;
};

export type CommunityVoteResultQuestion = {
  questionId: string;
  statement: string;
  upvoteCount: number;
  downvoteCount: number;
  totalVotes: number;
  upvotePercent: number | null;
  downvotePercent: number | null;
  winningChoice: CommunityVoteChoice | null;
};

export type CommunityVoteResultsResponse = {
  challengeId: string;
  date: string;
  questions: CommunityVoteResultQuestion[];
};

export type PredictionScoreQuestion = CommunityVoteResultQuestion & {
  prediction: CommunityVoteChoice;
  isCorrect: boolean | null;
  pointsEarned: number;
};

export type PredictionScoreResponse = {
  status: 'scored';
  challengeId: string;
  date: string;
  questions: PredictionScoreQuestion[];
  correctCount: number;
  basePoints: number;
  perfectBonus: number;
  totalPoints: number;
};

export type PredictionStateResponse = {
  challengeId: string;
  date: string;
  predictions: Record<string, CommunityVoteChoice>;
  score: PredictionScoreResponse | null;
};

export type PredictionSubmissionRequest = {
  date: string;
  questionId: string;
  choice: CommunityVoteChoice;
};

export type PredictionSubmissionResponse = {
  status: 'recorded';
  date: string;
  questionId: string;
  choice: CommunityVoteChoice;
};

export type PredictionScoreRequest = {
  date: string;
};

export type LeaderboardPeriod = 'daily' | 'weekly' | 'overall';

export type StreakBadge = 3 | 7 | 30;

export type PlayerStatsResponse = {
  username: string;
  totalPoints: number;
  correctPredictions: number;
  decisivePredictions: number;
  accuracy: number | null;
  currentStreak: number;
  longestStreak: number;
  completedGames: number;
  badges: StreakBadge[];
};

export type LeaderboardEntry = {
  rank: number;
  username: string;
  points: number;
  accuracy: number | null;
  currentStreak: number;
};

export type LeaderboardResponse = {
  period: LeaderboardPeriod;
  periodStart: string | null;
  entries: LeaderboardEntry[];
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0;

export const isCommunityVoteChoice = (
  value: unknown
): value is CommunityVoteChoice => value === 'upvote' || value === 'downvote';

export const isDailyChallengeResponse = (
  value: unknown
): value is DailyChallengeResponse => {
  if (
    !isRecord(value) ||
    !isNonEmptyString(value.id) ||
    !isNonEmptyString(value.date) ||
    !isNonEmptyString(value.votingStartsAt) ||
    !isNonEmptyString(value.votingEndsAt) ||
    !Array.isArray(value.questions) ||
    value.questions.length !== 5
  ) {
    return false;
  }

  return value.questions.every(
    (question: unknown) =>
      isRecord(question) &&
      isNonEmptyString(question.id) &&
      isNonEmptyString(question.category) &&
      isNonEmptyString(question.statement) &&
      question.votingStartsAt === value.votingStartsAt &&
      question.votingEndsAt === value.votingEndsAt
  );
};

export const isRedditPlayerResponse = (
  value: unknown
): value is RedditPlayerResponse =>
  isRecord(value) &&
  (value.authenticated === true
    ? isNonEmptyString(value.username)
    : value.authenticated === false && value.username === null);

export const isCommunityVoteSubmissionRequest = (
  value: unknown
): value is CommunityVoteSubmissionRequest =>
  isRecord(value) &&
  isNonEmptyString(value.questionId) &&
  isCommunityVoteChoice(value.choice);

export const isCommunityVoteStateResponse = (
  value: unknown
): value is CommunityVoteStateResponse =>
  isRecord(value) &&
  isNonEmptyString(value.challengeId) &&
  isNonEmptyString(value.date) &&
  isRecord(value.votes) &&
  Object.entries(value.votes).every(
    ([questionId, choice]) =>
      isNonEmptyString(questionId) && isCommunityVoteChoice(choice)
  );

export const isCommunityVoteSubmissionResponse = (
  value: unknown
): value is CommunityVoteSubmissionResponse =>
  isRecord(value) &&
  value.status === 'recorded' &&
  isNonEmptyString(value.questionId) &&
  isCommunityVoteChoice(value.choice);

export const isCommunityVoteResultsResponse = (
  value: unknown
): value is CommunityVoteResultsResponse =>
  isRecord(value) &&
  isNonEmptyString(value.challengeId) &&
  isNonEmptyString(value.date) &&
  Array.isArray(value.questions) &&
  value.questions.length === 5 &&
  value.questions.every(
    (question: unknown) =>
      isRecord(question) &&
      isNonEmptyString(question.questionId) &&
      isNonEmptyString(question.statement) &&
      Number.isSafeInteger(question.upvoteCount) &&
      Number(question.upvoteCount) >= 0 &&
      Number.isSafeInteger(question.downvoteCount) &&
      Number(question.downvoteCount) >= 0 &&
      Number.isSafeInteger(question.totalVotes) &&
      Number(question.totalVotes) >= 0 &&
      (typeof question.upvotePercent === 'number' ||
        question.upvotePercent === null) &&
      (typeof question.downvotePercent === 'number' ||
        question.downvotePercent === null) &&
      (question.winningChoice === null ||
        isCommunityVoteChoice(question.winningChoice))
  );

export const isPredictionSubmissionRequest = (
  value: unknown
): value is PredictionSubmissionRequest =>
  isRecord(value) &&
  isNonEmptyString(value.date) &&
  isNonEmptyString(value.questionId) &&
  isCommunityVoteChoice(value.choice);

export const isPredictionSubmissionResponse = (
  value: unknown
): value is PredictionSubmissionResponse =>
  isRecord(value) &&
  value.status === 'recorded' &&
  isNonEmptyString(value.date) &&
  isNonEmptyString(value.questionId) &&
  isCommunityVoteChoice(value.choice);

export const isPredictionScoreRequest = (
  value: unknown
): value is PredictionScoreRequest =>
  isRecord(value) && isNonEmptyString(value.date);

export const isPredictionScoreResponse = (
  value: unknown
): value is PredictionScoreResponse =>
  isRecord(value) &&
  value.status === 'scored' &&
  isNonEmptyString(value.challengeId) &&
  isNonEmptyString(value.date) &&
  Array.isArray(value.questions) &&
  value.questions.length === 5 &&
  value.questions.every(
    (question: unknown) =>
      isRecord(question) &&
      isNonEmptyString(question.questionId) &&
      isNonEmptyString(question.statement) &&
      isCommunityVoteChoice(question.prediction) &&
      (typeof question.isCorrect === 'boolean' ||
        question.isCorrect === null) &&
      Number.isSafeInteger(question.pointsEarned) &&
      Number(question.pointsEarned) >= 0 &&
      Number.isSafeInteger(question.upvoteCount) &&
      Number(question.upvoteCount) >= 0 &&
      Number.isSafeInteger(question.downvoteCount) &&
      Number(question.downvoteCount) >= 0 &&
      Number.isSafeInteger(question.totalVotes) &&
      Number(question.totalVotes) >= 0 &&
      (typeof question.upvotePercent === 'number' ||
        question.upvotePercent === null) &&
      (typeof question.downvotePercent === 'number' ||
        question.downvotePercent === null) &&
      (question.winningChoice === null ||
        isCommunityVoteChoice(question.winningChoice))
  ) &&
  Number.isSafeInteger(value.correctCount) &&
  Number(value.correctCount) >= 0 &&
  Number(value.correctCount) <= 5 &&
  Number.isSafeInteger(value.basePoints) &&
  Number(value.basePoints) >= 0 &&
  Number.isSafeInteger(value.perfectBonus) &&
  Number(value.perfectBonus) >= 0 &&
  Number.isSafeInteger(value.totalPoints) &&
  Number(value.totalPoints) >= 0;

export const isPredictionStateResponse = (
  value: unknown
): value is PredictionStateResponse =>
  isRecord(value) &&
  isNonEmptyString(value.challengeId) &&
  isNonEmptyString(value.date) &&
  isRecord(value.predictions) &&
  Object.entries(value.predictions).every(
    ([questionId, choice]) =>
      isNonEmptyString(questionId) && isCommunityVoteChoice(choice)
  ) &&
  (value.score === null || isPredictionScoreResponse(value.score));

export const isLeaderboardPeriod = (
  value: unknown
): value is LeaderboardPeriod =>
  value === 'daily' || value === 'weekly' || value === 'overall';

export const isPlayerStatsResponse = (
  value: unknown
): value is PlayerStatsResponse =>
  isRecord(value) &&
  isNonEmptyString(value.username) &&
  Number.isSafeInteger(value.totalPoints) &&
  Number(value.totalPoints) >= 0 &&
  Number.isSafeInteger(value.correctPredictions) &&
  Number(value.correctPredictions) >= 0 &&
  Number.isSafeInteger(value.decisivePredictions) &&
  Number(value.decisivePredictions) >= 0 &&
  (typeof value.accuracy === 'number' || value.accuracy === null) &&
  Number.isSafeInteger(value.currentStreak) &&
  Number(value.currentStreak) >= 0 &&
  Number.isSafeInteger(value.longestStreak) &&
  Number(value.longestStreak) >= 0 &&
  Number.isSafeInteger(value.completedGames) &&
  Number(value.completedGames) >= 0 &&
  Array.isArray(value.badges) &&
  value.badges.every((badge) => badge === 3 || badge === 7 || badge === 30);

export const isLeaderboardResponse = (
  value: unknown
): value is LeaderboardResponse =>
  isRecord(value) &&
  isLeaderboardPeriod(value.period) &&
  (value.periodStart === null || isNonEmptyString(value.periodStart)) &&
  Array.isArray(value.entries) &&
  value.entries.every(
    (entry: unknown) =>
      isRecord(entry) &&
      Number.isSafeInteger(entry.rank) &&
      Number(entry.rank) > 0 &&
      isNonEmptyString(entry.username) &&
      Number.isSafeInteger(entry.points) &&
      Number(entry.points) >= 0 &&
      (typeof entry.accuracy === 'number' || entry.accuracy === null) &&
      Number.isSafeInteger(entry.currentStreak) &&
      Number(entry.currentStreak) >= 0
  );

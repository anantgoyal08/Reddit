import { Hono } from 'hono';
import { context, reddit } from '@devvit/web/server';
import type {
  CommunityVoteSubmissionResponse,
  DailyChallengeResponse,
  LeaderboardResponse,
  PlayerStatsResponse,
  PredictionScoreResponse,
  PredictionSubmissionResponse,
  RedditPlayerResponse,
} from '../../shared/api';
import {
  isCommunityVoteSubmissionRequest,
  isLeaderboardPeriod,
  isPredictionScoreRequest,
  isPredictionSubmissionRequest,
} from '../../shared/api';
import { getChallengeForDate, getDailyChallenge } from '../core/challenge';
import { getLeaderboard, getPlayerStats } from '../core/progress';
import {
  getPlayerPredictions,
  scorePlayerPredictions,
  submitPrediction,
} from '../core/predictions';
import {
  getCommunityVoteResults,
  getPlayerCommunityVotes,
  submitCommunityVote,
} from '../core/votes';

type ApiErrorResponse = {
  status: 'error';
  message: string;
};

export const api = new Hono();

api.get('/challenge', (c) => {
  const challenge: DailyChallengeResponse = getDailyChallenge();
  return c.json(challenge);
});

api.get('/player', async (c) => {
  try {
    const user = await reddit.getCurrentUser();
    const player: RedditPlayerResponse = user
      ? { authenticated: true, username: user.username }
      : { authenticated: false, username: null };

    return c.json(player);
  } catch (error) {
    console.error('API Player Error: failed to read Reddit identity', error);
    return c.json<ApiErrorResponse>(
      {
        status: 'error',
        message: 'Reddit could not verify the current user.',
      },
      500
    );
  }
});

api.get('/profile', async (c) => {
  const { userId } = context;
  if (!userId) {
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'Sign in to Reddit to view your profile.' },
      401
    );
  }

  try {
    const user = await reddit.getCurrentUser();
    if (!user) {
      return c.json<ApiErrorResponse>(
        {
          status: 'error',
          message: 'Reddit could not verify the current user.',
        },
        401
      );
    }

    const previousDate = new Date(`${getDailyChallenge().date}T00:00:00.000Z`);
    previousDate.setUTCDate(previousDate.getUTCDate() - 1);
    const previousChallenge = getChallengeForDate(
      previousDate.toISOString().slice(0, 10)
    );
    if (previousChallenge) {
      const previousScore = await scorePlayerPredictions(
        previousChallenge,
        userId,
        user.username
      );
      if (previousScore === 'busy') {
        return c.json<ApiErrorResponse>(
          {
            status: 'error',
            message: 'Yesterday’s score is being updated. Reload your profile.',
          },
          503
        );
      }
    }

    const profile: PlayerStatsResponse = await getPlayerStats(
      userId,
      user.username
    );
    return c.json(profile);
  } catch (error) {
    console.error('API Profile Error: failed to load player stats', error);
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'Could not load your player stats.' },
      503
    );
  }
});

api.get('/leaderboard', async (c) => {
  const requestedPeriod = c.req.query('period') ?? 'daily';
  if (!isLeaderboardPeriod(requestedPeriod)) {
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'Choose daily, weekly, or overall.' },
      400
    );
  }

  const rawLimit = c.req.query('limit');
  const limit = rawLimit === undefined ? 10 : Number(rawLimit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'Leaderboard limit must be from 1 to 50.' },
      400
    );
  }

  try {
    const leaderboard: LeaderboardResponse = await getLeaderboard(
      requestedPeriod,
      limit
    );
    return c.json(leaderboard);
  } catch (error) {
    console.error(
      `API Leaderboard Error: failed to load ${requestedPeriod} leaderboard`,
      error
    );
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'Could not load leaderboard standings.' },
      503
    );
  }
});

api.get('/votes', async (c) => {
  const { userId } = context;
  if (!userId) {
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'Sign in to Reddit before voting.' },
      401
    );
  }

  try {
    const challenge = getDailyChallenge();
    return c.json(await getPlayerCommunityVotes(challenge, userId));
  } catch (error) {
    console.error('API Votes Error: failed to load player ballots', error);
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'Could not load your saved votes.' },
      503
    );
  }
});

api.post('/votes', async (c) => {
  const { userId } = context;
  if (!userId) {
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'Sign in to Reddit before voting.' },
      401
    );
  }

  let body: unknown;
  try {
    body = await c.req.json<unknown>();
  } catch {
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'Request body must be valid JSON.' },
      400
    );
  }

  if (!isCommunityVoteSubmissionRequest(body)) {
    return c.json<ApiErrorResponse>(
      {
        status: 'error',
        message: 'Submit a valid question ID and choose upvote or downvote.',
      },
      400
    );
  }

  const challenge = getDailyChallenge();
  const question = challenge.questions.find(
    (item) => item.id === body.questionId
  );
  if (!question) {
    return c.json<ApiErrorResponse>(
      {
        status: 'error',
        message: 'That question is not in today’s challenge.',
      },
      404
    );
  }

  try {
    const result = await submitCommunityVote(
      challenge,
      question,
      userId,
      body.choice
    );

    if (result.status === 'closed') {
      return c.json<ApiErrorResponse>(
        { status: 'error', message: 'Voting for this question is closed.' },
        409
      );
    }

    if (result.status === 'duplicate') {
      return c.json<ApiErrorResponse>(
        {
          status: 'error',
          message: 'You have already voted on this question.',
        },
        409
      );
    }

    if (result.status === 'busy') {
      return c.json<ApiErrorResponse>(
        { status: 'error', message: 'Voting is busy. Please try again.' },
        503
      );
    }

    const response: CommunityVoteSubmissionResponse = {
      status: 'recorded',
      questionId: question.id,
      choice: body.choice,
    };
    return c.json(response, 201);
  } catch (error) {
    console.error(
      `API Votes Error: failed to record vote for ${question.id}`,
      error
    );
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'Could not save your vote. Please retry.' },
      503
    );
  }
});

api.get('/votes/results', async (c) => {
  const date = c.req.query('date');
  const challenge = date ? getChallengeForDate(date) : undefined;
  if (!challenge) {
    return c.json<ApiErrorResponse>(
      {
        status: 'error',
        message: 'Provide a valid challenge date (YYYY-MM-DD).',
      },
      400
    );
  }

  if (Date.now() < Date.parse(challenge.votingEndsAt)) {
    return c.json<ApiErrorResponse>(
      {
        status: 'error',
        message: 'Community results are hidden until voting closes.',
      },
      409
    );
  }

  try {
    return c.json(await getCommunityVoteResults(challenge));
  } catch (error) {
    console.error(
      `API Vote Results Error: failed to load results for ${challenge.date}`,
      error
    );
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'Could not load community results.' },
      503
    );
  }
});

api.get('/predictions', async (c) => {
  const { userId } = context;
  if (!userId) {
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'Sign in to Reddit before playing.' },
      401
    );
  }

  const requestedDate = c.req.query('date');
  const challenge = requestedDate
    ? getChallengeForDate(requestedDate)
    : getDailyChallenge();
  if (!challenge) {
    return c.json<ApiErrorResponse>(
      {
        status: 'error',
        message: 'Provide a valid challenge date (YYYY-MM-DD).',
      },
      400
    );
  }

  try {
    return c.json(await getPlayerPredictions(challenge, userId));
  } catch (error) {
    console.error(
      `API Predictions Error: failed to load predictions for ${challenge.date}`,
      error
    );
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'Could not load your saved predictions.' },
      503
    );
  }
});

api.post('/predictions', async (c) => {
  const { userId } = context;
  if (!userId) {
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'Sign in to Reddit before playing.' },
      401
    );
  }

  let body: unknown;
  try {
    body = await c.req.json<unknown>();
  } catch {
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'Request body must be valid JSON.' },
      400
    );
  }

  if (!isPredictionSubmissionRequest(body)) {
    return c.json<ApiErrorResponse>(
      {
        status: 'error',
        message: 'Submit a valid date, question ID, and prediction.',
      },
      400
    );
  }

  const challenge = getChallengeForDate(body.date);
  if (!challenge) {
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'That challenge date is invalid.' },
      400
    );
  }
  const question = challenge.questions.find(
    (item) => item.id === body.questionId
  );
  if (!question) {
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'That question is not in this challenge.' },
      404
    );
  }

  try {
    const result = await submitPrediction(
      challenge,
      question,
      userId,
      body.choice
    );
    if (result === 'closed') {
      return c.json<ApiErrorResponse>(
        {
          status: 'error',
          message: 'Predictions are not open or the challenge has closed.',
        },
        409
      );
    }
    if (result === 'duplicate') {
      return c.json<ApiErrorResponse>(
        {
          status: 'error',
          message: 'You have already submitted a prediction for this question.',
        },
        409
      );
    }
    if (result === 'busy') {
      return c.json<ApiErrorResponse>(
        { status: 'error', message: 'Saving is busy. Please try again.' },
        503
      );
    }

    const response: PredictionSubmissionResponse = {
      status: 'recorded',
      date: challenge.date,
      questionId: question.id,
      choice: body.choice,
    };
    return c.json(response, 201);
  } catch (error) {
    console.error(
      `API Predictions Error: failed to save prediction for ${question.id}`,
      error
    );
    return c.json<ApiErrorResponse>(
      {
        status: 'error',
        message: 'Could not save your prediction. Please retry.',
      },
      503
    );
  }
});

api.post('/predictions/score', async (c) => {
  const { userId } = context;
  if (!userId) {
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'Sign in to Reddit before scoring.' },
      401
    );
  }

  let body: unknown;
  try {
    body = await c.req.json<unknown>();
  } catch {
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'Request body must be valid JSON.' },
      400
    );
  }

  if (!isPredictionScoreRequest(body)) {
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'Submit a valid challenge date.' },
      400
    );
  }
  const challenge = getChallengeForDate(body.date);
  if (!challenge) {
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'That challenge date is invalid.' },
      400
    );
  }

  try {
    const user = await reddit.getCurrentUser();
    if (!user) {
      return c.json<ApiErrorResponse>(
        {
          status: 'error',
          message: 'Reddit could not verify the current user.',
        },
        401
      );
    }
    const result = await scorePlayerPredictions(
      challenge,
      userId,
      user.username
    );
    if (result === 'closed') {
      return c.json<ApiErrorResponse>(
        { status: 'error', message: 'Results are hidden until voting closes.' },
        409
      );
    }
    if (result === 'incomplete') {
      return c.json<ApiErrorResponse>(
        {
          status: 'error',
          message: 'All five predictions are required before scoring.',
        },
        409
      );
    }
    if (result === 'busy') {
      return c.json<ApiErrorResponse>(
        { status: 'error', message: 'Scoring is busy. Please try again.' },
        503
      );
    }

    const response: PredictionScoreResponse = result;
    return c.json(response);
  } catch (error) {
    console.error(
      `API Predictions Error: failed to score challenge ${challenge.date}`,
      error
    );
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'Could not score this challenge.' },
      503
    );
  }
});

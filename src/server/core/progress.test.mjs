import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  applyCompletedGame,
  emptyProgress,
  getUtcWeekStart,
  toPlayerStatsResponse,
} from './progressMath.ts';

const scoreFor = (date, outcome = 'correct') => ({
  status: 'scored',
  challengeId: `karma-clash-${date}`,
  date,
  questions: Array.from({ length: 5 }, (_, index) => {
    const unresolved = outcome === 'unresolved' && index === 4;
    const isCorrect = outcome === 'mixed' && index === 4 ? false : true;
    return {
      questionId: `question-${index}`,
      statement: `Statement ${index}`,
      upvoteCount: unresolved ? 0 : 1,
      downvoteCount: 0,
      totalVotes: unresolved ? 0 : 1,
      upvotePercent: unresolved ? null : 100,
      downvotePercent: unresolved ? null : 0,
      winningChoice: unresolved ? null : 'upvote',
      prediction: 'upvote',
      isCorrect: unresolved ? null : isCorrect,
      pointsEarned: isCorrect ? 100 : 0,
    };
  }),
  correctCount: outcome === 'mixed' ? 4 : outcome === 'unresolved' ? 4 : 5,
  basePoints: outcome === 'mixed' ? 400 : outcome === 'unresolved' ? 400 : 500,
  perfectBonus: outcome === 'correct' ? 200 : 0,
  totalPoints: outcome === 'correct' ? 700 : 400,
});

describe('player streak and progress', () => {
  it('counts consecutive UTC challenge dates and resets after a missed day', () => {
    let progress = emptyProgress('player');
    progress = applyCompletedGame(progress, scoreFor('2026-03-01'), 'player');
    progress = applyCompletedGame(progress, scoreFor('2026-03-02'), 'player');
    assert.equal(progress.currentStreak, 2);

    progress = applyCompletedGame(progress, scoreFor('2026-03-04'), 'player');
    assert.equal(progress.currentStreak, 1);
    assert.equal(progress.longestStreak, 2);
  });

  it('unlocks badges from the longest streak and excludes unresolved questions from accuracy', () => {
    let progress = emptyProgress('player');
    for (let day = 1; day <= 30; day += 1) {
      const date = new Date(Date.UTC(2026, 3, day)).toISOString().slice(0, 10);
      progress = applyCompletedGame(progress, scoreFor(date), 'player');
    }

    const stats = toPlayerStatsResponse(progress, 'player', '2026-04-30');
    assert.equal(stats.currentStreak, 30);
    assert.deepEqual(stats.badges, [3, 7, 30]);
    assert.equal(stats.accuracy, 100);

    const oneUnresolved = applyCompletedGame(
      emptyProgress('player'),
      scoreFor('2026-04-04', 'unresolved'),
      'player'
    );
    assert.equal(toPlayerStatsResponse(oneUnresolved).accuracy, 100);
    assert.equal(toPlayerStatsResponse(oneUnresolved).decisivePredictions, 4);

    const mixed = applyCompletedGame(
      emptyProgress('player'),
      scoreFor('2026-04-04', 'mixed'),
      'player'
    );
    assert.equal(
      toPlayerStatsResponse(mixed, 'player', '2026-04-04').accuracy,
      80
    );
  });

  it('expires the displayed current streak after missing a full UTC day', () => {
    let progress = emptyProgress('player');
    progress = applyCompletedGame(progress, scoreFor('2026-05-01'), 'player');

    assert.equal(
      toPlayerStatsResponse(progress, 'player', '2026-05-02').currentStreak,
      1
    );
    assert.equal(
      toPlayerStatsResponse(progress, 'player', '2026-05-03').currentStreak,
      0
    );
  });

  it('uses Monday as the start of the UTC leaderboard week', () => {
    assert.equal(getUtcWeekStart('2026-03-01'), '2026-02-23');
    assert.equal(getUtcWeekStart('2026-03-02'), '2026-03-02');
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { calculatePredictionScore } from './predictionMath.ts';

const results = {
  challengeId: 'karma-clash-2026-01-01',
  date: '2026-01-01',
  questions: Array.from({ length: 5 }, (_, index) => ({
    questionId: `question-${index}`,
    statement: `Statement ${index}`,
    upvoteCount: 8,
    downvoteCount: 2,
    totalVotes: 10,
    upvotePercent: 80,
    downvotePercent: 20,
    winningChoice: 'upvote',
  })),
};

describe('prediction scoring', () => {
  it('awards 100 points per correct answer and the five-answer bonus', () => {
    const predictions = Object.fromEntries(
      results.questions.map((question) => [question.questionId, 'upvote'])
    );

    const score = calculatePredictionScore(results, predictions);

    assert.equal(score.correctCount, 5);
    assert.equal(score.basePoints, 500);
    assert.equal(score.perfectBonus, 200);
    assert.equal(score.totalPoints, 700);
  });

  it('does not award points when the community has no decisive result', () => {
    const tiedResults = {
      ...results,
      questions: results.questions.map((question, index) =>
        index === 0
          ? {
              ...question,
              upvoteCount: 0,
              downvoteCount: 0,
              totalVotes: 0,
              upvotePercent: null,
              downvotePercent: null,
              winningChoice: null,
            }
          : question
      ),
    };
    const predictions = Object.fromEntries(
      results.questions.map((question) => [question.questionId, 'upvote'])
    );

    const score = calculatePredictionScore(tiedResults, predictions);

    assert.equal(score.questions[0].isCorrect, null);
    assert.equal(score.questions[0].pointsEarned, 0);
    assert.equal(score.perfectBonus, 0);
    assert.equal(score.totalPoints, 400);
  });

  it('requires a prediction for each of the five questions', () => {
    assert.throws(
      () => calculatePredictionScore(results, { 'question-0': 'upvote' }),
      /All five predictions are required/
    );
  });
});

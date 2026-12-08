import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { summarizeVoteCounts } from './voteMath.ts';

describe('community vote results', () => {
  const question = {
    id: 'pizza',
    statement: 'Pineapple belongs on pizza.',
  };

  it('calculates percentages from recorded votes and identifies the winner', () => {
    assert.deepEqual(summarizeVoteCounts(question, 18, 7), {
      questionId: 'pizza',
      statement: 'Pineapple belongs on pizza.',
      upvoteCount: 18,
      downvoteCount: 7,
      totalVotes: 25,
      upvotePercent: 72,
      downvotePercent: 28,
      winningChoice: 'upvote',
    });
  });

  it('represents no votes and tied votes without inventing a winner', () => {
    assert.deepEqual(summarizeVoteCounts(question, 0, 0), {
      questionId: 'pizza',
      statement: 'Pineapple belongs on pizza.',
      upvoteCount: 0,
      downvoteCount: 0,
      totalVotes: 0,
      upvotePercent: null,
      downvotePercent: null,
      winningChoice: null,
    });
    assert.equal(summarizeVoteCounts(question, 4, 4).winningChoice, null);
  });

  it('rejects invalid counts', () => {
    assert.throws(() => summarizeVoteCounts(question, -1, 2));
    assert.throws(() => summarizeVoteCounts(question, 1.5, 2));
  });
});

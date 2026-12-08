import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  isCommunityVoteSubmissionRequest,
  isDailyChallengeResponse,
  isRedditPlayerResponse,
} from '../../shared/api.ts';
import { getChallengeForDate, getDailyChallenge } from './challenge.ts';

describe('daily challenge', () => {
  it('returns the same five-question challenge for the same UTC day', () => {
    const first = getDailyChallenge(new Date('2026-12-06T01:00:00Z'));
    const later = getDailyChallenge(new Date('2026-12-06T22:30:00Z'));

    assert.deepEqual(first, later);
    assert.equal(first.questions.length, 5);
    assert.equal(
      new Set(first.questions.map((question) => question.id)).size,
      5
    );
  });

  it('changes the curated set at the UTC day boundary', () => {
    const beforeMidnight = getDailyChallenge(new Date('2026-12-06T23:59:59Z'));
    const afterMidnight = getDailyChallenge(new Date('2026-12-07T00:00:00Z'));

    assert.notEqual(beforeMidnight.id, afterMidnight.id);
    assert.notDeepEqual(
      beforeMidnight.questions.map((question) => question.id),
      afterMidnight.questions.map((question) => question.id)
    );
    assert.equal(afterMidnight.votingStartsAt, '2026-12-07T00:00:00.000Z');
    assert.equal(afterMidnight.votingEndsAt, '2026-12-08T00:00:00.000Z');
  });

  it('does not expose results or recorded vote totals before voting closes', () => {
    const challenge = getDailyChallenge(new Date('2026-12-06T12:00:00Z'));

    for (const question of challenge.questions) {
      assert.equal('correctResult' in question, false);
      assert.equal('upvoteCount' in question, false);
      assert.equal('downvoteCount' in question, false);
    }

    assert.equal(isDailyChallengeResponse(challenge), true);
  });

  it('rejects a malformed challenge response', () => {
    assert.equal(
      isDailyChallengeResponse({
        id: 'bad',
        date: '2026-12-06',
        votingStartsAt: '2026-12-06T00:00:00.000Z',
        votingEndsAt: '2026-12-07T00:00:00.000Z',
        questions: [],
      }),
      false
    );
  });
});

describe('Reddit player response', () => {
  it('accepts a verified account and a logged-out response', () => {
    assert.equal(
      isRedditPlayerResponse({ authenticated: true, username: 'test_user' }),
      true
    );
    assert.equal(
      isRedditPlayerResponse({ authenticated: false, username: null }),
      true
    );
  });

  it('rejects a username marked as unverified', () => {
    assert.equal(
      isRedditPlayerResponse({
        authenticated: false,
        username: 'client_supplied_name',
      }),
      false
    );
  });
});

describe('community vote request', () => {
  it('accepts only a valid question choice', () => {
    assert.equal(
      isCommunityVoteSubmissionRequest({
        questionId: 'pizza',
        choice: 'upvote',
      }),
      true
    );
    assert.equal(
      isCommunityVoteSubmissionRequest({
        questionId: 'pizza',
        choice: 'maybe',
        userId: 'untrusted-client-id',
      }),
      false
    );
  });
});

describe('challenge date lookup', () => {
  it('returns a challenge only for a valid calendar date', () => {
    assert.equal(getChallengeForDate('2026-02-29'), undefined);
    assert.equal(getChallengeForDate('not-a-date'), undefined);
    assert.equal(getChallengeForDate('2026-02-28')?.date, '2026-02-28');
  });
});

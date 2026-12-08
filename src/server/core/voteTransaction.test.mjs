import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { recordVoteAtomically } from './voteTransaction.ts';

class MemoryVoteStore {
  ballots = new Map();
  totals = new Map();
  versions = new Map();

  async get(key) {
    return this.ballots.get(key);
  }

  async watch(key) {
    const initialVersion = this.versions.get(key) ?? 0;
    const operations = [];

    return {
      multi: async () => {},
      set: async (targetKey, value) => {
        operations.push({ type: 'set', key: targetKey, value });
        return this;
      },
      hIncrBy: async (targetKey, field, increment) => {
        operations.push({
          type: 'increment',
          key: targetKey,
          field,
          increment,
        });
        return this;
      },
      expire: async () => this,
      exec: async () => {
        if ((this.versions.get(key) ?? 0) !== initialVersion) return null;

        for (const operation of operations) {
          if (operation.type === 'set') {
            this.ballots.set(operation.key, operation.value);
          } else {
            const totals = this.totals.get(operation.key) ?? {};
            totals[operation.field] =
              (totals[operation.field] ?? 0) + operation.increment;
            this.totals.set(operation.key, totals);
          }
        }

        this.versions.set(key, initialVersion + 1);
        return [];
      },
      discard: async () => {},
      unwatch: async () => this,
    };
  }
}

describe('atomic community votes', () => {
  it('stores the vote and aggregate together, and rejects duplicate submissions', async () => {
    const store = new MemoryVoteStore();

    assert.equal(
      await recordVoteAtomically(
        store,
        'ballot:user-1',
        'totals:q1',
        'upvote',
        100
      ),
      'recorded'
    );
    assert.equal(
      await recordVoteAtomically(
        store,
        'ballot:user-1',
        'totals:q1',
        'downvote',
        100
      ),
      'duplicate'
    );
    assert.deepEqual(store.totals.get('totals:q1'), { upvote: 1 });
    assert.equal(store.ballots.get('ballot:user-1'), 'upvote');
  });

  it('allows only one of two simultaneous submissions from the same user', async () => {
    const store = new MemoryVoteStore();
    const results = await Promise.all([
      recordVoteAtomically(store, 'ballot:user-1', 'totals:q1', 'upvote', 100),
      recordVoteAtomically(store, 'ballot:user-1', 'totals:q1', 'upvote', 100),
    ]);

    assert.equal(results.filter((result) => result === 'recorded').length, 1);
    assert.equal(results.filter((result) => result === 'duplicate').length, 1);
    assert.deepEqual(store.totals.get('totals:q1'), { upvote: 1 });
  });
});

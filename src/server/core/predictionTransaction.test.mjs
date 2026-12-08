import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { recordOnceAtomically } from './predictionTransaction.ts';

class MemoryPredictionStore {
  values = new Map();
  versions = new Map();

  async get(key) {
    return this.values.get(key);
  }

  async watch(key) {
    const initialVersion = this.versions.get(key) ?? 0;
    let value;

    return {
      multi: async () => {},
      set: async (_key, nextValue) => {
        value = nextValue;
        return this;
      },
      expire: async () => this,
      exec: async () => {
        if ((this.versions.get(key) ?? 0) !== initialVersion) return null;
        this.values.set(key, value);
        this.versions.set(key, initialVersion + 1);
        return [];
      },
      discard: async () => {},
      unwatch: async () => this,
    };
  }
}

describe('write-once prediction storage', () => {
  it('locks the first choice and rejects a different later choice', async () => {
    const store = new MemoryPredictionStore();

    assert.equal(
      await recordOnceAtomically(store, 'prediction:one', 'upvote', 100),
      'recorded'
    );
    assert.equal(
      await recordOnceAtomically(store, 'prediction:one', 'downvote', 100),
      'duplicate'
    );
    assert.equal(store.values.get('prediction:one'), 'upvote');
  });

  it('allows only one simultaneous submission for a question', async () => {
    const store = new MemoryPredictionStore();
    const results = await Promise.all([
      recordOnceAtomically(store, 'prediction:one', 'upvote', 100),
      recordOnceAtomically(store, 'prediction:one', 'downvote', 100),
    ]);

    assert.equal(results.filter((result) => result === 'recorded').length, 1);
    assert.equal(results.filter((result) => result === 'duplicate').length, 1);
  });
});

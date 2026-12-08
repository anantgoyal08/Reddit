export type VoteTransaction = {
  multi(): Promise<void>;
  set(key: string, value: string): Promise<unknown>;
  hIncrBy(key: string, field: string, increment: number): Promise<unknown>;
  expire(key: string, seconds: number): Promise<unknown>;
  exec(): Promise<unknown[] | null>;
  discard(): Promise<void>;
  unwatch(): Promise<unknown>;
};

export type VoteTransactionStore = {
  get(key: string): Promise<string | undefined>;
  watch(key: string): Promise<VoteTransaction>;
};

export type AtomicVoteResult = 'recorded' | 'duplicate' | 'busy';

export const recordVoteAtomically = async (
  store: VoteTransactionStore,
  ballotKey: string,
  totalsKey: string,
  choice: string,
  ballotTtlSeconds: number,
  maxAttempts = 5
): Promise<AtomicVoteResult> => {
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const transaction = await store.watch(ballotKey);
    let transactionStarted = false;
    let transactionFinished = false;

    try {
      const existingVote = await store.get(ballotKey);
      if (existingVote !== undefined) {
        await transaction.unwatch();
        transactionFinished = true;
        return 'duplicate';
      }

      await transaction.multi();
      transactionStarted = true;
      await transaction.set(ballotKey, choice);
      await transaction.hIncrBy(totalsKey, choice, 1);
      await transaction.expire(ballotKey, ballotTtlSeconds);

      const result = await transaction.exec();
      transactionFinished = true;
      if (result === null) continue;
      return 'recorded';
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

  return 'busy';
};

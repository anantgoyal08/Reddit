type PredictionTransaction = {
  multi(): Promise<unknown>;
  set(key: string, value: string): Promise<unknown>;
  expire(key: string, seconds: number): Promise<unknown>;
  exec(): Promise<unknown[] | null>;
  discard(): Promise<unknown>;
  unwatch(): Promise<unknown>;
};

type PredictionStore = {
  get(key: string): Promise<string | undefined>;
  watch(key: string): Promise<PredictionTransaction>;
};

export type RecordOnceResult = 'recorded' | 'duplicate' | 'busy';

export const recordOnceAtomically = async (
  store: PredictionStore,
  key: string,
  value: string,
  ttlSeconds?: number,
  maxAttempts = 5
): Promise<RecordOnceResult> => {
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const transaction = await store.watch(key);
    let transactionStarted = false;
    let transactionFinished = false;

    try {
      if ((await store.get(key)) !== undefined) {
        await transaction.unwatch();
        transactionFinished = true;
        return 'duplicate';
      }

      await transaction.multi();
      transactionStarted = true;
      await transaction.set(key, value);
      if (ttlSeconds !== undefined) await transaction.expire(key, ttlSeconds);

      if ((await transaction.exec()) === null) {
        transactionFinished = true;
        continue;
      }
      transactionFinished = true;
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

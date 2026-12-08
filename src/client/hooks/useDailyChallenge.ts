import { useCallback, useEffect, useState } from 'react';
import {
  isDailyChallengeResponse,
  type DailyChallengeResponse,
} from '../../shared/api';

export const useDailyChallenge = () => {
  const [challenge, setChallenge] = useState<DailyChallengeResponse | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNumber, setReloadNumber] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    const loadChallenge = async () => {
      setLoading(true);
      setError(null);

      try {
        const response = await fetch('/api/challenge', {
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(
            `The challenge request failed (HTTP ${response.status}).`
          );
        }

        const body: unknown = await response.json();
        if (!isDailyChallengeResponse(body)) {
          throw new Error(
            'The server returned a challenge in an unexpected format.'
          );
        }

        setChallenge(body);
      } catch (loadError) {
        if (controller.signal.aborted) return;
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'Could not load today’s challenge. Please try again.'
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    void loadChallenge();
    return () => controller.abort();
  }, [reloadNumber]);

  const reload = useCallback(() => {
    setReloadNumber((current) => current + 1);
  }, []);

  return { challenge, loading, error, reload };
};

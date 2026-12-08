import { useCallback, useEffect, useState } from 'react';
import {
  isRedditPlayerResponse,
  type RedditPlayerResponse,
} from '../../shared/api';

export const useRedditPlayer = () => {
  const [player, setPlayer] = useState<RedditPlayerResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNumber, setReloadNumber] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    const loadPlayer = async () => {
      setLoading(true);
      setError(null);

      try {
        const response = await fetch('/api/player', {
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(
            `Reddit identity could not be checked (HTTP ${response.status}).`
          );
        }

        const body: unknown = await response.json();
        if (!isRedditPlayerResponse(body)) {
          throw new Error(
            'The server returned Reddit identity in an unexpected format.'
          );
        }

        setPlayer(body);
      } catch (loadError) {
        if (controller.signal.aborted) return;
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'Could not verify the Reddit account. Please try again.'
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    void loadPlayer();
    return () => controller.abort();
  }, [reloadNumber]);

  const reload = useCallback(() => {
    setReloadNumber((current) => current + 1);
  }, []);

  return { player, loading, error, reload };
};

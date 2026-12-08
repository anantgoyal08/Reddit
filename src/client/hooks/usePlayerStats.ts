import { useCallback, useEffect, useState } from 'react';
import {
  isPlayerStatsResponse,
  type PlayerStatsResponse,
} from '../../shared/api';

type StatsSnapshot = {
  username: string;
  reloadNumber: number;
  stats: PlayerStatsResponse;
};

type StatsError = {
  username: string;
  reloadNumber: number;
  message: string;
};

export const usePlayerStats = (username: string | null) => {
  const [snapshot, setSnapshot] = useState<StatsSnapshot | null>(null);
  const [errorState, setErrorState] = useState<StatsError | null>(null);
  const [reloadNumber, setReloadNumber] = useState(0);

  useEffect(() => {
    if (!username) return;

    const controller = new AbortController();
    const loadStats = async () => {
      try {
        const response = await fetch('/api/profile', {
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(
            `Could not load player stats (HTTP ${response.status}).`
          );
        }
        const body: unknown = await response.json();
        if (!isPlayerStatsResponse(body)) {
          throw new Error(
            'The server returned player stats in an unexpected format.'
          );
        }
        setSnapshot({ username, reloadNumber, stats: body });
      } catch (loadError) {
        if (controller.signal.aborted) return;
        setErrorState({
          username,
          reloadNumber,
          message:
            loadError instanceof Error
              ? loadError.message
              : 'Could not load your player stats.',
        });
      }
    };

    void loadStats();
    return () => controller.abort();
  }, [username, reloadNumber]);

  const reload = useCallback(() => {
    setReloadNumber((current) => current + 1);
  }, []);

  const stats =
    username && snapshot?.username === username ? snapshot.stats : null;
  const error =
    username &&
    errorState?.username === username &&
    errorState.reloadNumber === reloadNumber
      ? errorState.message
      : null;
  const loading =
    Boolean(username) &&
    (snapshot?.username !== username ||
      snapshot.reloadNumber !== reloadNumber) &&
    error === null;

  return { stats, loading, error, reload };
};

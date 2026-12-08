import { useCallback, useEffect, useState } from 'react';
import {
  isLeaderboardResponse,
  type LeaderboardPeriod,
  type LeaderboardResponse,
} from '../../shared/api';

export const useLeaderboard = (period: LeaderboardPeriod, limit: number) => {
  const [leaderboard, setLeaderboard] = useState<LeaderboardResponse | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNumber, setReloadNumber] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const loadLeaderboard = async () => {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(
          `/api/leaderboard?period=${period}&limit=${limit}`,
          { signal: controller.signal }
        );
        if (!response.ok) {
          throw new Error(
            `Could not load leaderboard (HTTP ${response.status}).`
          );
        }
        const body: unknown = await response.json();
        if (!isLeaderboardResponse(body) || body.period !== period) {
          throw new Error('The server returned an unexpected leaderboard.');
        }
        setLeaderboard(body);
      } catch (loadError) {
        if (controller.signal.aborted) return;
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'Could not load leaderboard standings.'
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    void loadLeaderboard();
    return () => controller.abort();
  }, [period, limit, reloadNumber]);

  const reload = useCallback(() => {
    setReloadNumber((current) => current + 1);
  }, []);

  return { leaderboard, loading, error, reload };
};

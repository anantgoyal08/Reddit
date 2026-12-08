import { useCallback, useEffect, useState } from 'react';
import {
  isCommunityVoteStateResponse,
  isCommunityVoteSubmissionResponse,
  type CommunityVoteChoice,
} from '../../shared/api';

type VoteSnapshot = {
  date: string;
  votes: Record<string, CommunityVoteChoice>;
};

type VoteError = {
  date: string;
  message: string;
};

export const useCommunityVotes = (
  challengeDate: string | undefined,
  isAuthenticated: boolean
) => {
  const [snapshot, setSnapshot] = useState<VoteSnapshot | null>(null);
  const [loadingDate, setLoadingDate] = useState<string | null>(null);
  const [submittingQuestionId, setSubmittingQuestionId] = useState<
    string | null
  >(null);
  const [voteError, setVoteError] = useState<VoteError | null>(null);
  const [reloadNumber, setReloadNumber] = useState(0);

  useEffect(() => {
    if (!challengeDate || !isAuthenticated) return;

    const controller = new AbortController();
    const loadVotes = async () => {
      setLoadingDate(challengeDate);
      setVoteError(null);

      try {
        const response = await fetch('/api/votes', {
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(
            `Could not load saved votes (HTTP ${response.status}).`
          );
        }

        const body: unknown = await response.json();
        if (!isCommunityVoteStateResponse(body)) {
          throw new Error(
            'The server returned saved votes in an unexpected format.'
          );
        }
        if (body.date !== challengeDate) {
          throw new Error(
            'Today’s challenge changed. Refresh the game to continue.'
          );
        }

        setSnapshot({ date: challengeDate, votes: body.votes });
      } catch (loadError) {
        if (controller.signal.aborted) return;
        setVoteError({
          date: challengeDate,
          message:
            loadError instanceof Error
              ? loadError.message
              : 'Could not load your saved votes.',
        });
      } finally {
        if (!controller.signal.aborted) setLoadingDate(null);
      }
    };

    void loadVotes();
    return () => controller.abort();
  }, [challengeDate, isAuthenticated, reloadNumber]);

  const submitVote = useCallback(
    async (questionId: string, choice: CommunityVoteChoice) => {
      const voteDate = challengeDate;
      if (!voteDate || !isAuthenticated) {
        return false;
      }

      setSubmittingQuestionId(questionId);
      setVoteError(null);

      try {
        const response = await fetch('/api/votes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ questionId, choice }),
        });

        if (!response.ok) {
          if (response.status === 409) {
            setReloadNumber((current) => current + 1);
          }
          throw new Error(
            response.status === 409
              ? 'This vote is closed or has already been submitted.'
              : `Could not save your vote (HTTP ${response.status}).`
          );
        }

        const body: unknown = await response.json();
        if (
          !isCommunityVoteSubmissionResponse(body) ||
          body.questionId !== questionId ||
          body.choice !== choice
        ) {
          throw new Error(
            'The server returned an unexpected vote confirmation.'
          );
        }

        setSnapshot((current) =>
          current && current.date === voteDate
            ? {
                date: voteDate,
                votes: { ...current.votes, [questionId]: choice },
              }
            : { date: voteDate, votes: { [questionId]: choice } }
        );
        return true;
      } catch (submitError) {
        setVoteError({
          date: voteDate,
          message:
            submitError instanceof Error
              ? submitError.message
              : 'Could not save your vote. Please try again.',
        });
        return false;
      } finally {
        setSubmittingQuestionId(null);
      }
    },
    [challengeDate, isAuthenticated]
  );

  const reload = useCallback(() => {
    setReloadNumber((current) => current + 1);
  }, []);

  const votes =
    isAuthenticated && snapshot && snapshot.date === challengeDate
      ? snapshot.votes
      : {};
  const error =
    challengeDate && voteError?.date === challengeDate
      ? voteError.message
      : null;
  const loading =
    Boolean(challengeDate) &&
    isAuthenticated &&
    (loadingDate === challengeDate ||
      (snapshot?.date !== challengeDate && error === null));

  return {
    votes,
    loading,
    submittingQuestionId,
    error,
    submitVote,
    reload,
  };
};

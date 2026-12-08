import { useCallback, useEffect, useState } from 'react';
import {
  isPredictionScoreResponse,
  isPredictionStateResponse,
  isPredictionSubmissionResponse,
  type CommunityVoteChoice,
  type DailyChallengeResponse,
  type PredictionScoreResponse,
} from '../../shared/api';

type PredictionSnapshot = {
  date: string;
  predictions: Record<string, CommunityVoteChoice>;
  score: PredictionScoreResponse | null;
};

type PredictionError = {
  date: string;
  message: string;
};

export const usePredictions = (
  challenge: DailyChallengeResponse | null | undefined,
  isAuthenticated: boolean
) => {
  const [snapshot, setSnapshot] = useState<PredictionSnapshot | null>(null);
  const [loadingDate, setLoadingDate] = useState<string | null>(null);
  const [submittingQuestionId, setSubmittingQuestionId] = useState<
    string | null
  >(null);
  const [errorState, setErrorState] = useState<PredictionError | null>(null);
  const [reloadNumber, setReloadNumber] = useState(0);
  const challengeDate = challenge?.date;

  useEffect(() => {
    if (!challenge || !isAuthenticated) return;

    const controller = new AbortController();
    const loadPredictions = async () => {
      setLoadingDate(challenge.date);
      setErrorState(null);

      try {
        const response = await fetch(
          `/api/predictions?date=${encodeURIComponent(challenge.date)}`,
          { signal: controller.signal }
        );
        if (!response.ok) {
          throw new Error(
            `Could not load saved predictions (HTTP ${response.status}).`
          );
        }

        const body: unknown = await response.json();
        if (!isPredictionStateResponse(body) || body.date !== challenge.date) {
          throw new Error(
            'The server returned saved predictions in an unexpected format.'
          );
        }

        let score = body.score;
        if (
          score === null &&
          Object.keys(body.predictions).length === challenge.questions.length &&
          Date.now() >= Date.parse(challenge.votingEndsAt)
        ) {
          const scoreResponse = await fetch('/api/predictions/score', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ date: challenge.date }),
            signal: controller.signal,
          });
          if (scoreResponse.ok) {
            const scoreBody: unknown = await scoreResponse.json();
            if (
              !isPredictionScoreResponse(scoreBody) ||
              scoreBody.date !== challenge.date
            ) {
              throw new Error(
                'The server returned an invalid challenge score.'
              );
            }
            score = scoreBody;
          } else if (scoreResponse.status !== 409) {
            throw new Error(
              `Could not score this challenge (HTTP ${scoreResponse.status}).`
            );
          }
        }

        setSnapshot({
          date: challenge.date,
          predictions: body.predictions,
          score,
        });
      } catch (loadError) {
        if (controller.signal.aborted) return;
        setErrorState({
          date: challenge.date,
          message:
            loadError instanceof Error
              ? loadError.message
              : 'Could not load your saved predictions.',
        });
      } finally {
        if (!controller.signal.aborted) setLoadingDate(null);
      }
    };

    void loadPredictions();
    const timeUntilClose =
      Date.parse(challenge.votingEndsAt) - Date.now() + 100;
    const closeTimer =
      timeUntilClose > 0
        ? window.setTimeout(
            () => setReloadNumber((current) => current + 1),
            timeUntilClose
          )
        : undefined;

    return () => {
      controller.abort();
      if (closeTimer !== undefined) window.clearTimeout(closeTimer);
    };
  }, [challenge, isAuthenticated, reloadNumber]);

  const submitPrediction = useCallback(
    async (questionId: string, choice: CommunityVoteChoice) => {
      if (!challengeDate || !isAuthenticated) return false;

      setSubmittingQuestionId(questionId);
      setErrorState(null);
      try {
        const response = await fetch('/api/predictions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ date: challengeDate, questionId, choice }),
        });
        if (!response.ok) {
          if (response.status === 409) {
            setReloadNumber((current) => current + 1);
          }
          throw new Error(
            response.status === 409
              ? 'Predictions are closed or this question was already answered.'
              : `Could not save your prediction (HTTP ${response.status}).`
          );
        }

        const body: unknown = await response.json();
        if (
          !isPredictionSubmissionResponse(body) ||
          body.date !== challengeDate ||
          body.questionId !== questionId ||
          body.choice !== choice
        ) {
          throw new Error(
            'The server returned an unexpected prediction confirmation.'
          );
        }

        setSnapshot((current) =>
          current && current.date === challengeDate
            ? {
                ...current,
                predictions: {
                  ...current.predictions,
                  [questionId]: choice,
                },
              }
            : {
                date: challengeDate,
                predictions: { [questionId]: choice },
                score: null,
              }
        );
        return true;
      } catch (submitError) {
        setErrorState({
          date: challengeDate,
          message:
            submitError instanceof Error
              ? submitError.message
              : 'Could not save your prediction. Please try again.',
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

  const predictions =
    isAuthenticated && snapshot && snapshot.date === challengeDate
      ? snapshot.predictions
      : {};
  const score =
    isAuthenticated && snapshot && snapshot.date === challengeDate
      ? snapshot.score
      : null;
  const error =
    challengeDate && errorState?.date === challengeDate
      ? errorState.message
      : null;
  const loading =
    Boolean(challengeDate) &&
    isAuthenticated &&
    (loadingDate === challengeDate ||
      (snapshot?.date !== challengeDate && error === null));

  return {
    predictions,
    score,
    loading,
    submittingQuestionId,
    error,
    submitPrediction,
    reload,
  };
};

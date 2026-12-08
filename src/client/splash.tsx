import './index.css';

import { requestExpandedMode } from '@devvit/web/client';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { useDailyChallenge } from './hooks/useDailyChallenge';
import { useRedditPlayer } from './hooks/useRedditPlayer';

export const Splash = () => {
  const { challenge, loading, error, reload } = useDailyChallenge();
  const {
    player,
    loading: playerLoading,
    error: playerError,
    reload: reloadPlayer,
  } = useRedditPlayer();
  const firstQuestion = challenge?.questions[0];

  return (
    <main className="splash-shell">
      <div className="splash-card">
        <div className="splash-topline">
          <span className="brand-mark">
            K<span>✦</span>
          </span>
          <span className="brand-name">
            KARMA<span>CLASH</span>
          </span>
          <span className="splash-player">
            {player?.authenticated
              ? `Hi, ${player.username}`
              : playerLoading
                ? 'Checking Reddit account…'
                : 'Reddit player'}
          </span>
        </div>
        <div className="splash-content">
          <p className="eyebrow muted-eyebrow">
            {challenge
              ? `TODAY’S CROWD CHECK · ${challenge.date} UTC`
              : 'TODAY’S CROWD CHECK · 5 QUESTIONS'}
          </p>
          <h1>
            Think you know Reddit?
            <br />
            <span>Predict the crowd.</span>
          </h1>
          <div className="splash-question">
            <span className="category-tag">
              {firstQuestion?.category ?? 'TODAY’S QUESTION'}
            </span>
            <p>
              {firstQuestion?.statement ??
                (loading
                  ? 'Loading today’s first question…'
                  : 'Today’s question is unavailable.')}
            </p>
          </div>
          {error && (
            <div className="splash-error" role="alert">
              <p>Couldn’t load today’s challenge.</p>
              <button className="text-button" type="button" onClick={reload}>
                Try again
              </button>
            </div>
          )}
          {playerError && (
            <div className="splash-error" role="alert">
              <p>Couldn’t verify your Reddit account. {playerError}</p>
              <button
                className="text-button"
                type="button"
                onClick={reloadPlayer}
              >
                Try again
              </button>
            </div>
          )}
          <button
            className="button button-primary splash-button"
            type="button"
            disabled={!challenge}
            onClick={(event) => requestExpandedMode(event.nativeEvent, 'game')}
          >
            Play today’s challenge <span aria-hidden="true">→</span>
          </button>
          <p className="splash-caption">
            {player && !player.authenticated
              ? 'Sign in to Reddit to use a verified player account.'
              : 'Make your call. See how the community thinks.'}
          </p>
        </div>
      </div>
    </main>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);

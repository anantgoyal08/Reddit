import './index.css';

import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { CommunityVoteChoice, LeaderboardPeriod } from '../shared/api';
import { useCommunityVotes } from './hooks/useCommunityVotes';
import { useDailyChallenge } from './hooks/useDailyChallenge';
import { useLeaderboard } from './hooks/useLeaderboard';
import { usePredictions } from './hooks/usePredictions';
import { usePlayerStats } from './hooks/usePlayerStats';
import { useRedditPlayer } from './hooks/useRedditPlayer';

type Choice = CommunityVoteChoice;
type Screen =
  | 'home'
  | 'predict'
  | 'vote'
  | 'results'
  | 'leaderboard'
  | 'profile'
  | 'community';
const navigation: { id: Screen; label: string; icon: string }[] = [
  { id: 'home', label: 'Home', icon: '⌂' },
  { id: 'leaderboard', label: 'Leaderboard', icon: '♛' },
  { id: 'community', label: 'Community battle', icon: '◉' },
];

const choiceLabel = (choice: Choice | undefined) =>
  choice === 'upvote'
    ? 'UPVOTE'
    : choice === 'downvote'
      ? 'DOWNVOTE'
      : 'Not answered';

const initials = (name: string) => name.slice(0, 1).toUpperCase();

export function ChoiceButtons({
  onChoose,
  disabled = false,
  selected,
}: {
  onChoose: (choice: Choice) => void;
  disabled?: boolean;
  selected?: Choice | undefined;
}) {
  return (
    <div className="choice-row">
      <button
        className={`choice-button choice-up ${selected === 'upvote' ? 'is-selected' : ''}`}
        type="button"
        disabled={disabled}
        onClick={() => onChoose('upvote')}
      >
        <span className="choice-emoji" aria-hidden="true">
          👍
        </span>
        <span>UPVOTE</span>
      </button>
      <button
        className={`choice-button choice-down ${selected === 'downvote' ? 'is-selected' : ''}`}
        type="button"
        disabled={disabled}
        onClick={() => onChoose('downvote')}
      >
        <span className="choice-emoji" aria-hidden="true">
          👎
        </span>
        <span>DOWNVOTE</span>
      </button>
    </div>
  );
}

export function App() {
  const { challenge, loading, error, reload } = useDailyChallenge();
  const {
    player,
    loading: playerLoading,
    error: playerError,
    reload: reloadPlayer,
  } = useRedditPlayer();
  const questions = challenge?.questions ?? [];
  const {
    votes: communityVotes,
    loading: votesLoading,
    submittingQuestionId,
    error: voteError,
    submitVote,
    reload: reloadVotes,
  } = useCommunityVotes(challenge?.date, player?.authenticated === true);
  const {
    predictions,
    score,
    loading: predictionsLoading,
    submittingQuestionId: submittingPredictionQuestionId,
    error: predictionError,
    submitPrediction,
    reload: reloadPredictions,
  } = usePredictions(challenge, player?.authenticated === true);
  const isAuthenticated = player?.authenticated === true;
  const {
    stats: playerStats,
    loading: profileLoading,
    error: profileError,
    reload: reloadProfile,
  } = usePlayerStats(player?.authenticated ? player.username : null);
  const {
    leaderboard: dailyPreview,
    loading: dailyPreviewLoading,
    error: dailyPreviewError,
    reload: reloadDailyPreview,
  } = useLeaderboard('daily', 3);
  const [screen, setScreen] = useState<Screen>('home');
  const [questionIndex, setQuestionIndex] = useState(0);
  const [voteIndex, setVoteIndex] = useState(0);
  const [leaderboardPeriod, setLeaderboardPeriod] =
    useState<LeaderboardPeriod>('daily');
  const {
    leaderboard,
    loading: leaderboardLoading,
    error: leaderboardError,
    reload: reloadLeaderboard,
  } = useLeaderboard(leaderboardPeriod, 10);
  const [notice, setNotice] = useState('');
  const [shareStatus, setShareStatus] = useState('');
  const username = player?.authenticated ? player.username : 'Reddit player';
  const currentQuestion = questions[questionIndex];
  const currentVoteQuestion = questions[voteIndex];
  const predictionCount = Object.keys(predictions).length;
  const voteCount = Object.keys(communityVotes).length;
  const shareText = score
    ? `KARMA CLASH\nToday's Challenge: ${score.correctCount}/5 correct\nScore: ${score.totalPoints} points\nStreak: ${playerStats?.currentStreak ?? '—'} days`
    : '';

  const copyShareResult = async () => {
    if (!shareText) return;
    try {
      if (!navigator.clipboard?.writeText) {
        setShareStatus(
          'Clipboard access is unavailable here. Select the text below and copy it.'
        );
        return;
      }
      await navigator.clipboard.writeText(shareText);
      setShareStatus('Copied! Paste your result into a Reddit comment.');
    } catch (error) {
      console.error('Share result Error: could not access the clipboard', error);
      setShareStatus(
        'Could not copy automatically. Select the text below and copy it.'
      );
    }
  };

  useEffect(() => {
    if (!score) return;
    reloadProfile();
    reloadDailyPreview();
    reloadLeaderboard();
  }, [score, reloadProfile, reloadDailyPreview, reloadLeaderboard]);

  const savePrediction = async (choice: Choice) => {
    if (!currentQuestion || predictions[currentQuestion.id]) return;
    if (await submitPrediction(currentQuestion.id, choice)) {
      setNotice('Your prediction has been saved and locked.');
    }
  };

  const continuePrediction = () => {
    if (questionIndex === questions.length - 1) {
      setScreen('results');
      setNotice('');
      return;
    }
    setQuestionIndex((index) => index + 1);
    setNotice('');
  };

  const saveCommunityVote = async (choice: Choice) => {
    if (!currentVoteQuestion || communityVotes[currentVoteQuestion.id]) return;
    const saved = await submitVote(currentVoteQuestion.id, choice);
    if (saved) {
      setNotice('Your community vote has been saved and locked.');
    }
  };

  const continueVoting = () => {
    if (voteIndex === questions.length - 1) {
      setScreen('results');
      setNotice('');
      return;
    }
    setVoteIndex((index) => index + 1);
    setNotice('');
  };

  const startPredictions = () => {
    if (questions.length === 0) return;
    if (!player?.authenticated) {
      setNotice('Sign in to Reddit to save your predictions.');
      return;
    }
    setQuestionIndex(0);
    setNotice('');
    setScreen('predict');
  };

  const startVoting = () => {
    if (questions.length === 0 || !player?.authenticated) return;
    setVoteIndex(0);
    setNotice('');
    setScreen('vote');
  };

  const openScreen = (nextScreen: Screen) => {
    setNotice('');
    setScreen(nextScreen);
  };

  const renderHome = () => (
    <>
      <section className="welcome-banner">
        <div className="welcome-copy">
          <div className="eyebrow">
            <span className="live-dot" /> THE DAILY CROWD CHECK
          </div>
          <h1>
            Think you know
            <br />
            the Reddit crowd?
          </h1>
          <p>
            Make your call. See how the community thinks. Stack up your points.
          </p>
          <button
            className="button button-light"
            type="button"
            onClick={startPredictions}
            disabled={!challenge}
          >
            Play today’s challenge <span aria-hidden="true">→</span>
          </button>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="orbit orbit-one" />
          <div className="orbit orbit-two" />
          <div className="hero-badge">
            K<br />
            <span>VS</span>
            <br />C
          </div>
          <div className="float-chip chip-up">👍 UP</div>
          <div className="float-chip chip-down">👎 DOWN</div>
          <div className="spark spark-one">✦</div>
          <div className="spark spark-two">✳</div>
        </div>
      </section>

      <div className="section-heading">
        <div>
          <p className="eyebrow muted-eyebrow">YOUR GAME TODAY</p>
          <h2>Daily challenge</h2>
        </div>
        <span className="date-pill">
          {challenge
            ? `5 quick predictions · ${challenge.date} UTC`
            : '5 quick predictions'}
        </span>
      </div>

      <section className="dashboard-grid">
        <article className="challenge-card">
          <div className="card-topline">
            <span className="category-tag">TODAY’S MIX</span>
            <span className="card-spark" aria-hidden="true">
              ✦
            </span>
          </div>
          <h3>
            Five hot takes.
            <br />
            One crowd to read.
          </h3>
          <p>
            From food debates to everyday truths, how well can you predict the
            room?
          </p>
          <div className="question-preview">
            <span className="preview-number">01</span>
            <span>
              {questions[0]?.statement ?? 'Loading today’s first question…'}
            </span>
            <span className="preview-arrow" aria-hidden="true">
              ↗
            </span>
          </div>
          <button
            className="text-button"
            type="button"
            onClick={startPredictions}
            disabled={!challenge}
          >
            Jump into the challenge <span aria-hidden="true">→</span>
          </button>
          {!playerLoading && !player?.authenticated && (
            <p className="footnote">
              Sign in to Reddit to save predictions and earn points.
            </p>
          )}
        </article>

        <div className="side-stack">
          <article className="stat-card streak-card">
            <div className="stat-icon flame" aria-hidden="true">
              ✦
            </div>
            <div>
              <p className="eyebrow muted-eyebrow">CURRENT STREAK</p>
              <strong>
                {profileLoading ? '…' : (playerStats?.currentStreak ?? '—')}{' '}
                <small>days</small>
              </strong>
              <p className="stat-note">
                {profileError
                  ? 'Could not load your streak.'
                  : !isAuthenticated
                    ? 'Sign in to see your streak.'
                    : `Best streak: ${playerStats?.longestStreak ?? 0} days`}
              </p>
            </div>
          </article>
          <article className="stat-card points-card">
            <div className="stat-icon star" aria-hidden="true">
              ✧
            </div>
            <div>
              <p className="eyebrow muted-eyebrow">TOTAL POINTS</p>
              <strong>
                {profileLoading ? '…' : (playerStats?.totalPoints ?? '—')}{' '}
                <small>pts</small>
              </strong>
              <p className="stat-note">
                {profileError
                  ? 'Could not load your points.'
                  : !isAuthenticated
                    ? 'Sign in to see your points.'
                    : `${playerStats?.completedGames ?? 0} completed games`}
              </p>
            </div>
          </article>
        </div>
      </section>

      <section className="vote-invite">
        <div className="vote-invite-icon" aria-hidden="true">
          ◉
        </div>
        <div>
          <p className="eyebrow muted-eyebrow">HAVE YOUR SAY</p>
          <h3>Vote on today’s statements</h3>
          <p>
            {player?.authenticated
              ? 'Your community votes are separate from your predictions.'
              : 'Sign in to Reddit before casting a community vote.'}
          </p>
        </div>
        <button
          className="button button-outline"
          type="button"
          onClick={startVoting}
          disabled={!challenge || !player?.authenticated || votesLoading}
        >
          Cast votes <span aria-hidden="true">→</span>
        </button>
      </section>

      <section className="leader-preview">
        <div className="section-heading compact-heading">
          <div>
            <p className="eyebrow muted-eyebrow">THE CROWD’S CHAMPIONS</p>
            <h2>Leaderboard</h2>
          </div>
          <button
            className="text-button"
            type="button"
            onClick={() => openScreen('leaderboard')}
          >
            See all <span aria-hidden="true">→</span>
          </button>
        </div>
        {dailyPreviewLoading ? (
          <p className="footnote" role="status">
            Loading today’s standings…
          </p>
        ) : dailyPreviewError ? (
          <div className="challenge-error" role="alert">
            <p>{dailyPreviewError}</p>
            <button
              className="text-button"
              type="button"
              onClick={reloadDailyPreview}
            >
              Retry
            </button>
          </div>
        ) : dailyPreview?.entries.length ? (
          <ol className="leaderboard-preview-list">
            {dailyPreview.entries.map((entry) => (
              <li className="leaderboard-preview-row" key={entry.username}>
                <span className="leaderboard-rank">{entry.rank}</span>
                <strong>{entry.username}</strong>
                <span>{entry.points} pts</span>
              </li>
            ))}
          </ol>
        ) : (
          <div className="empty-row">
            <span className="empty-medal" aria-hidden="true">
              ♛
            </span>
            <p>No scores yet today. Finish a challenge to join the board.</p>
          </div>
        )}
      </section>
    </>
  );

  const renderPrediction = () => {
    if (!currentQuestion) return null;
    const savedChoice = predictions[currentQuestion.id];
    return (
      <section className="play-panel">
        <button
          className="back-button"
          type="button"
          onClick={() => openScreen('home')}
        >
          <span aria-hidden="true">←</span> Back to home
        </button>
        <div className="progress-header">
          <div>
            <p className="eyebrow muted-eyebrow">PREDICT THE CROWD</p>
            <h1>Make your call</h1>
          </div>
          <span className="progress-count">
            {questionIndex + 1}
            <span> / 5</span>
          </span>
        </div>
        <div
          className="progress-track"
          aria-label={`Question ${questionIndex + 1} of 5`}
        >
          <span
            style={{
              width: `${((questionIndex + 1) / questions.length) * 100}%`,
            }}
          />
        </div>
        <article className="question-card">
          <span className="category-tag">{currentQuestion.category}</span>
          <p className="question-kicker">
            What will most people in this community choose?
          </p>
          <h2>{currentQuestion.statement}</h2>
          <p className="question-hint">
            Trust your read of the room. Results stay hidden until voting
            closes.
          </p>
        </article>
        <ChoiceButtons
          onChoose={savePrediction}
          disabled={
            Boolean(savedChoice) ||
            predictionsLoading ||
            Boolean(predictionError) ||
            submittingPredictionQuestionId === currentQuestion.id ||
            !player?.authenticated
          }
          selected={savedChoice}
        />
        {predictionsLoading && (
          <p className="footnote" role="status">
            Loading your saved predictions…
          </p>
        )}
        {predictionError && (
          <div className="challenge-error" role="alert">
            <p>{predictionError}</p>
            <button
              className="text-button"
              type="button"
              onClick={reloadPredictions}
            >
              Reload saved predictions
            </button>
          </div>
        )}
        {savedChoice ? (
          <div className="confirmation-panel">
            <span className="confirmation-check" aria-hidden="true">
              ✓
            </span>
            <div>
              <strong>Prediction locked: {choiceLabel(savedChoice)}</strong>
              <p>
                Your prediction is saved to your Reddit account and cannot be
                changed.
              </p>
            </div>
            <button
              className="button button-primary"
              type="button"
              onClick={continuePrediction}
            >
              {questionIndex === questions.length - 1
                ? 'Finish'
                : 'Next question'}{' '}
              <span aria-hidden="true">→</span>
            </button>
          </div>
        ) : !player?.authenticated ? (
          <p className="footnote">Sign in to Reddit to submit a prediction.</p>
        ) : (
          <p className="footnote">
            Choose once for each question. You can’t change a submitted
            prediction.
          </p>
        )}
        {notice && (
          <p className="notice" role="status">
            {notice}
          </p>
        )}
      </section>
    );
  };

  const renderVoting = () => {
    if (!currentVoteQuestion) return null;
    const savedChoice = communityVotes[currentVoteQuestion.id];
    return (
      <section className="play-panel">
        <button
          className="back-button"
          type="button"
          onClick={() => openScreen('home')}
        >
          <span aria-hidden="true">←</span> Back to home
        </button>
        <div className="progress-header">
          <div>
            <p className="eyebrow muted-eyebrow">COMMUNITY VOTE</p>
            <h1>Have your say</h1>
          </div>
          <span className="progress-count">
            {voteIndex + 1}
            <span> / 5</span>
          </span>
        </div>
        <div
          className="progress-track"
          aria-label={`Vote ${voteIndex + 1} of 5`}
        >
          <span
            style={{ width: `${((voteIndex + 1) / questions.length) * 100}%` }}
          />
        </div>
        <article className="question-card vote-question-card">
          <span className="category-tag">{currentVoteQuestion.category}</span>
          <p className="question-kicker">Cast your community vote</p>
          <h2>{currentVoteQuestion.statement}</h2>
          <p className="question-hint">
            This is your actual in-game vote—not your prediction. The tally
            stays hidden until voting closes.
          </p>
        </article>
        <ChoiceButtons
          onChoose={saveCommunityVote}
          disabled={
            Boolean(savedChoice) ||
            votesLoading ||
            submittingQuestionId === currentVoteQuestion.id ||
            !player?.authenticated
          }
          selected={savedChoice}
        />
        {votesLoading && (
          <p className="footnote" role="status">
            Loading your saved votes…
          </p>
        )}
        {voteError && (
          <div className="challenge-error" role="alert">
            <p>{voteError}</p>
            <button className="text-button" type="button" onClick={reloadVotes}>
              Reload saved votes
            </button>
          </div>
        )}
        {savedChoice ? (
          <div className="confirmation-panel">
            <span className="confirmation-check" aria-hidden="true">
              ✓
            </span>
            <div>
              <strong>Community vote saved</strong>
              <p>
                Your vote is stored for this Reddit community and cannot be
                changed.
              </p>
            </div>
            <button
              className="button button-primary"
              type="button"
              onClick={continueVoting}
            >
              {voteIndex === questions.length - 1
                ? 'Finish voting'
                : 'Next statement'}{' '}
              <span aria-hidden="true">→</span>
            </button>
          </div>
        ) : (
          <p className="footnote">
            {player?.authenticated
              ? 'One vote per statement. Community totals stay hidden until voting closes.'
              : 'Sign in to Reddit to submit a community vote.'}
          </p>
        )}
        {notice && (
          <p className="notice" role="status">
            {notice}
          </p>
        )}
      </section>
    );
  };

  const renderResults = () => (
    <section className="play-panel results-panel">
      <div className="results-symbol" aria-hidden="true">
        ✦
      </div>
      <p className="eyebrow muted-eyebrow">YOUR DAILY CHALLENGE</p>
      <h1>{score ? `${score.totalPoints} points` : 'Nice work showing up.'}</h1>
      <p className="results-intro">
        {score
          ? `You got ${score.correctCount} of 5 right.`
          : 'Crowd results and points appear after the community voting window closes.'}
      </p>
      <div className="result-list">
        {questions.map((question, index) => {
          const result = score?.questions.find(
            (item) => item.questionId === question.id
          );
          return (
            <article className="result-item" key={question.id}>
              <span className="result-index">
                {String(index + 1).padStart(2, '0')}
              </span>
              <div className="result-copy">
                <p>{question.statement}</p>
                <span>
                  Your prediction:{' '}
                  <strong>
                    {choiceLabel(
                      result?.prediction ?? predictions[question.id]
                    )}
                  </strong>
                </span>
                {result && (
                  <span>
                    {result.totalVotes > 0
                      ? `Crowd: ${result.upvotePercent}% upvote · ${result.downvotePercent}% downvote · ${result.winningChoice ? `${choiceLabel(result.winningChoice)} wins` : 'tie'}`
                      : 'No community votes were recorded'}
                  </span>
                )}
              </div>
              {result ? (
                <span
                  className={
                    result.isCorrect === true
                      ? 'result-correct'
                      : result.isCorrect === false
                        ? 'result-incorrect'
                        : 'result-pending'
                  }
                >
                  {result.isCorrect === true
                    ? `Correct · +${result.pointsEarned}`
                    : result.isCorrect === false
                      ? 'Not quite · +0'
                      : 'No decisive result'}
                </span>
              ) : (
                <span className="result-pending">Results pending</span>
              )}
            </article>
          );
        })}
      </div>
      <div className="results-foot">
        <p>
          {score
            ? `${score.basePoints} points${score.perfectBonus ? ` + ${score.perfectBonus} perfect-game bonus` : ''}`
            : `${predictionCount} of 5 predictions saved`}
        </p>
        <button
          className="button button-primary"
          type="button"
          onClick={() => openScreen('home')}
        >
          Back to home <span aria-hidden="true">→</span>
        </button>
      </div>
      <p className="notice" role="status">
        {predictionError
          ? predictionError
          : score
            ? 'Your score was calculated from your locked predictions and recorded community votes.'
            : `${predictionCount} of 5 predictions and ${voteCount} of 5 community votes are saved for today’s challenge.`}
      </p>
      <section className="share-card" aria-labelledby="share-result-heading">
        <div>
          <p className="eyebrow muted-eyebrow">TAKE IT TO REDDIT</p>
          <h2 id="share-result-heading">Share your result</h2>
          <p>Copy this text and paste it into a Reddit comment.</p>
        </div>
        {score && (
          <textarea
            aria-label="Shareable Karma Clash result"
            className="share-text"
            onFocus={(event) => event.currentTarget.select()}
            readOnly
            value={shareText}
          />
        )}
        <button
          className="button button-outline"
          type="button"
          disabled={!score}
          onClick={copyShareResult}
        >
          Copy result
        </button>
        <p className="share-status" role="status">
          {shareStatus ||
            (score
              ? 'Your result stays private until you choose to share it.'
              : 'Sharing unlocks after the community vote closes.')}
        </p>
      </section>
    </section>
  );

  const renderLeaderboard = () => (
    <section className="content-panel">
      <p className="eyebrow muted-eyebrow">THE CROWD’S CHAMPIONS</p>
      <h1>Leaderboard</h1>
      <p className="panel-intro">
        Rankings are for this Reddit community. Points reset for daily and
        weekly boards; overall points keep growing.
      </p>
      <div
        className="leader-tabs"
        role="tablist"
        aria-label="Leaderboard period"
      >
        {(['daily', 'weekly', 'overall'] as const).map((period) => (
          <button
            type="button"
            className={`leader-tab ${leaderboardPeriod === period ? 'is-active' : ''}`}
            key={period}
            role="tab"
            aria-selected={leaderboardPeriod === period}
            onClick={() => setLeaderboardPeriod(period)}
          >
            {period[0]?.toUpperCase()}
            {period.slice(1)}
          </button>
        ))}
      </div>
      {leaderboardLoading ? (
        <div className="empty-state" role="status">
          <div className="empty-illustration" aria-hidden="true">
            ♛
          </div>
          <h2>Loading standings…</h2>
        </div>
      ) : leaderboardError ? (
        <div className="challenge-error" role="alert">
          <p>{leaderboardError}</p>
          <button
            className="text-button"
            type="button"
            onClick={reloadLeaderboard}
          >
            Retry standings
          </button>
        </div>
      ) : leaderboard?.entries.length ? (
        <ol className="leaderboard-list" role="tabpanel">
          {leaderboard.entries.map((entry) => (
            <li className="leaderboard-row" key={entry.rank}>
              <span className="leaderboard-rank">{entry.rank}</span>
              <div className="leaderboard-user">
                <strong>{entry.username}</strong>
                <span>
                  Accuracy{' '}
                  {entry.accuracy === null ? '—' : `${entry.accuracy}%`}
                  {' · '}
                  {entry.currentStreak} day streak
                </span>
              </div>
              <strong className="leaderboard-points">
                {entry.points} <small>pts</small>
              </strong>
            </li>
          ))}
        </ol>
      ) : (
        <div className="empty-state" role="tabpanel">
          <div className="empty-illustration" aria-hidden="true">
            ♛
          </div>
          <h2>No scores {leaderboardPeriod === 'daily' ? 'today' : 'yet'}.</h2>
          <p>
            Complete all five predictions and check back after the community
            vote closes to join this board.
          </p>
          <button
            className="button button-primary"
            type="button"
            onClick={startPredictions}
            disabled={!isAuthenticated}
          >
            Play today’s challenge <span aria-hidden="true">→</span>
          </button>
        </div>
      )}
    </section>
  );

  const renderProfile = () => (
    <section className="content-panel profile-panel">
      <p className="eyebrow muted-eyebrow">YOUR PLAYER CARD</p>
      <div className="profile-heading">
        <div className="profile-avatar">{initials(username)}</div>
        <div>
          <h1>{username}</h1>
          <p>Karma Clash player</p>
        </div>
      </div>
      {profileLoading && (
        <p className="footnote" role="status">
          Loading your player stats…
        </p>
      )}
      {profileError && (
        <div className="challenge-error" role="alert">
          <p>{profileError}</p>
          <button className="text-button" type="button" onClick={reloadProfile}>
            Reload stats
          </button>
        </div>
      )}
      {!isAuthenticated && (
        <p className="footnote">Sign in to Reddit to view your player stats.</p>
      )}
      <div className="profile-stats">
        <div>
          <span>Total points</span>
          <strong>{playerStats?.totalPoints ?? '—'}</strong>
        </div>
        <div>
          <span>Current streak</span>
          <strong>{playerStats?.currentStreak ?? '—'}</strong>
        </div>
        <div>
          <span>Longest streak</span>
          <strong>{playerStats?.longestStreak ?? '—'}</strong>
        </div>
        <div>
          <span>Games completed</span>
          <strong>{playerStats?.completedGames ?? '—'}</strong>
        </div>
        <div>
          <span>Accuracy</span>
          <strong>
            {playerStats?.accuracy === null
              ? '—'
              : playerStats
                ? `${playerStats.accuracy}%`
                : '—'}
          </strong>
        </div>
      </div>
      <div className="badge-section">
        <h2>Streak badges</h2>
        <div className="badge-row">
          {([3, 7, 30] as const).map((milestone) => {
            const earned = playerStats?.badges.includes(milestone) ?? false;
            return (
              <span
                className={`badge ${earned ? 'earned-badge' : 'locked-badge'}`}
                key={milestone}
              >
                ✦ <small>{milestone} DAYS</small>
              </span>
            );
          })}
        </div>
        <p>
          Badges unlock when your longest daily-play streak reaches each
          milestone.
        </p>
      </div>
      <button
        className="button button-primary"
        type="button"
        onClick={startPredictions}
      >
        Play today’s challenge <span aria-hidden="true">→</span>
      </button>
    </section>
  );

  const renderCommunity = () => (
    <section className="content-panel">
      <p className="eyebrow muted-eyebrow">SUBREDDITS, SIDE BY SIDE</p>
      <h1>Community battle</h1>
      <p className="panel-intro">
        Which participating community can predict the crowd best?
      </p>
      <div className="battle-banner">
        <div className="battle-emblem" aria-hidden="true">
          !
        </div>
        <div>
          <strong>Cross-community standings are not available yet.</strong>
          <p>
            Devvit Redis data is isolated by subreddit installation, so this
            app cannot safely combine points or count participants across
            communities.
          </p>
        </div>
      </div>
      <div className="empty-state battle-empty">
        <div className="empty-illustration" aria-hidden="true">
          ⚔
        </div>
        <h2>No shared battle totals</h2>
        <p>
          We will not invent cross-community rankings. A future battle needs an
          approved shared HTTP service and a way to verify participating
          installations. For now, each subreddit has its own leaderboard.
        </p>
        <button
          className="button button-primary"
          type="button"
          onClick={() => openScreen('leaderboard')}
        >
          View this community’s leaderboard <span aria-hidden="true">→</span>
        </button>
      </div>
    </section>
  );

  const screenContent = {
    home: renderHome,
    predict: renderPrediction,
    vote: renderVoting,
    results: renderResults,
    leaderboard: renderLeaderboard,
    profile: renderProfile,
    community: renderCommunity,
  }[screen]();

  return (
    <div className="app-shell">
      <header className="topbar">
        <button
          className="brand"
          type="button"
          onClick={() => openScreen('home')}
          aria-label="Karma Clash home"
        >
          <span className="brand-mark">
            K<span>✦</span>
          </span>
          <span className="brand-name">
            KARMA<span>CLASH</span>
          </span>
        </button>
        <p className="brand-tagline">
          Think you know Reddit? <strong>Predict the crowd!</strong>
        </p>
        <button
          className="user-chip"
          type="button"
          onClick={() => openScreen('profile')}
        >
          <span className="user-avatar">{initials(username)}</span>
          <span className="user-name">{username}</span>
          <span className="user-chevron" aria-hidden="true">
            ⌄
          </span>
        </button>
      </header>

      <div className="app-body">
        <aside className="sidebar" aria-label="Main navigation">
          <p className="sidebar-label">PLAY</p>
          <nav>
            {navigation.map((item) => (
              <button
                className={`nav-item ${screen === item.id ? 'is-active' : ''}`}
                key={item.id}
                type="button"
                onClick={() => openScreen(item.id)}
              >
                <span className="nav-icon" aria-hidden="true">
                  {item.icon}
                </span>
                {item.label}
              </button>
            ))}
          </nav>
          <div className="sidebar-bottom">
            <div className="sidebar-promo">
              <span className="promo-icon" aria-hidden="true">
                ✦
              </span>
              <strong>Read the room.</strong>
              <p>Earn points for knowing what the crowd thinks.</p>
              <button
                type="button"
                onClick={startPredictions}
                disabled={!challenge}
              >
                Start playing →
              </button>
            </div>
            <p className="sidebar-footnote">MADE FOR REDDIT COMMUNITIES</p>
          </div>
        </aside>

        <main className="main-content">
          {playerError && (
            <div className="challenge-error" role="alert">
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
          {!playerLoading && player && !player.authenticated && (
            <p className="challenge-status" role="status">
              Sign in to Reddit to use a verified player account.
            </p>
          )}
          {loading && !challenge && (
            <p className="challenge-status" role="status">
              Loading today’s challenge…
            </p>
          )}
          {error && (
            <div className="challenge-error" role="alert">
              <p>Couldn’t load today’s challenge. {error}</p>
              <button className="text-button" type="button" onClick={reload}>
                Try again
              </button>
            </div>
          )}
          {screenContent}
          <footer className="page-footer">
            <span>
              KARMA CLASH <span aria-hidden="true">✦</span>
            </span>
            <span>Play fair. Predict the crowd.</span>
          </footer>
        </main>
      </div>
      <nav className="mobile-nav" aria-label="Mobile navigation">
        {navigation.map((item) => (
          <button
            className={screen === item.id ? 'is-active' : ''}
            key={item.id}
            type="button"
            onClick={() => openScreen(item.id)}
          >
            <span aria-hidden="true">{item.icon}</span>
            {item.label}
          </button>
        ))}
      </nav>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

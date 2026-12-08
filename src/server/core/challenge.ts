import type {
  ChallengeQuestion,
  DailyChallengeResponse,
} from '../../shared/api';

const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;

type CuratedQuestion = Omit<
  ChallengeQuestion,
  'votingStartsAt' | 'votingEndsAt'
>;

const questionSets: CuratedQuestion[][] = [
  [
    {
      id: 'pineapple-pizza',
      category: 'FOOD TAKES',
      statement: 'Pineapple belongs on pizza.',
    },
    {
      id: 'five-minutes-away',
      category: 'TOO REAL',
      statement: '“I’m 5 minutes away” means you have not left home yet.',
    },
    {
      id: 'reread-message',
      category: 'DAILY LIFE',
      statement: 'You reread a message at least three times before sending it.',
    },
    {
      id: 'dog-video-day',
      category: 'INTERNET CULTURE',
      statement: 'A good dog video can fix a bad day.',
    },
    {
      id: 'one-fry',
      category: 'FOOD TAKES',
      statement: '“Want some fries?” always means you can have exactly one.',
    },
  ],
  [
    {
      id: 'cold-pizza',
      category: 'FOOD TAKES',
      statement: 'Cold pizza is a perfectly good breakfast.',
    },
    {
      id: 'snooze-button',
      category: 'DAILY LIFE',
      statement: 'The snooze button makes getting up harder, not easier.',
    },
    {
      id: 'tabs-open',
      category: 'TOO REAL',
      statement:
        'Having 20 browser tabs open is a reasonable way to stay organized.',
    },
    {
      id: 'voice-notes',
      category: 'INTERNET CULTURE',
      statement: 'A voice note is better than a long text message.',
    },
    {
      id: 'movie-rewatch',
      category: 'ENTERTAINMENT',
      statement: 'Rewatching a favorite movie beats starting something new.',
    },
  ],
  [
    {
      id: 'breakfast-dinner',
      category: 'FOOD TAKES',
      statement: 'Breakfast food tastes better at dinner.',
    },
    {
      id: 'read-receipts',
      category: 'DAILY LIFE',
      statement: 'Read receipts create more stress than they solve.',
    },
    {
      id: 'instructions-last',
      category: 'TOO REAL',
      statement:
        'You would rather try to assemble something before reading the instructions.',
    },
    {
      id: 'pet-personality',
      category: 'INTERNET CULTURE',
      statement:
        'People’s pets often have the same personality as their owners.',
    },
    {
      id: 'rainy-day',
      category: 'DAILY LIFE',
      statement: 'A rainy day is the best excuse to stay in and do nothing.',
    },
  ],
];

export const getDailyChallenge = (
  now: Date = new Date()
): DailyChallengeResponse => {
  const startOfDay = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate()
  );
  const dayNumber = Math.floor(startOfDay / DAY_IN_MILLISECONDS);
  const date = new Date(startOfDay).toISOString().slice(0, 10);
  const votingStartsAt = new Date(startOfDay).toISOString();
  const votingEndsAt = new Date(startOfDay + DAY_IN_MILLISECONDS).toISOString();
  const setIndex =
    ((dayNumber % questionSets.length) + questionSets.length) %
    questionSets.length;
  const questions = questionSets[setIndex];

  if (!questions) {
    throw new Error(`No curated question set found for ${date}`);
  }

  return {
    id: `karma-clash-${date}`,
    date,
    votingStartsAt,
    votingEndsAt,
    questions: questions.map((question) => ({
      ...question,
      votingStartsAt,
      votingEndsAt,
    })),
  };
};

export const getChallengeForDate = (
  date: string
): DailyChallengeResponse | undefined => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;

  const requestedDate = new Date(`${date}T12:00:00.000Z`);
  if (
    Number.isNaN(requestedDate.getTime()) ||
    requestedDate.toISOString().slice(0, 10) !== date
  ) {
    return undefined;
  }

  const challenge = getDailyChallenge(requestedDate);
  return challenge.date === date ? challenge : undefined;
};

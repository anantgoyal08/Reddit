import { context, reddit } from '@devvit/web/server';

export const createPost = async () => {
  const { subredditName } = context;
  if (!subredditName) {
    throw new Error('Cannot create a Karma Clash post without a subreddit.');
  }

  return await reddit.submitCustomPost({
    subredditName,
    title: 'Karma Clash: Think you know Reddit?',
    entry: 'default',
  });
};

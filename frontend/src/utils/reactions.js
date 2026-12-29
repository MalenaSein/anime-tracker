export const REACTION_OPTIONS = Object.freeze([
  { key: 'like', emoji: '👍' },
  { key: 'love', emoji: '❤️' },
  { key: 'haha', emoji: '😂' },
  { key: 'wow', emoji: '😮' },
  { key: 'sad', emoji: '😢' },
  { key: 'fire', emoji: '🔥' }
]);

export const REACTION_EMOJI = Object.freeze(
  REACTION_OPTIONS.reduce((map, option) => ({ ...map, [option.key]: option.emoji }), {})
);

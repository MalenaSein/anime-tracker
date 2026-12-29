const ALLOWED_REACTIONS = Object.freeze(['like', 'love', 'haha', 'wow', 'sad', 'fire']);
const ALLOWED_REACTION_SET = new Set(ALLOWED_REACTIONS);

function normalizeReaction(value) {
  if (typeof value !== 'string') return null;
  const reaction = value.trim().toLowerCase();
  return ALLOWED_REACTION_SET.has(reaction) ? reaction : null;
}

module.exports = {
  ALLOWED_REACTIONS,
  normalizeReaction
};

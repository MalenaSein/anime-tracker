const db = require('../config/database');

const XP_PER_LEVEL = 100;

const XP_RULES = {
  anime_completed: { amount: 50, dailyCap: 200 },
  anime_rated: { amount: 15, dailyCap: 75 },
  episode_rated: { amount: 10, dailyCap: 100 },
  streaming_set: { amount: 10, dailyCap: 50 }
};

function calculateProgress(totalXp) {
  const safeXp = Math.max(0, Number(totalXp) || 0);
  return {
    totalXp: safeXp,
    level: Math.floor(safeXp / XP_PER_LEVEL) + 1,
    xpIntoLevel: safeXp % XP_PER_LEVEL,
    xpForNextLevel: XP_PER_LEVEL
  };
}

async function ensureUserStats(userId) {
  await db.query('INSERT IGNORE INTO user_stats (user_id, total_xp) VALUES (?, 0)', [userId]);
}

async function awardEvent(userId, type, refId, amount, dailyCap) {
  const [existing] = await db.query(
    'SELECT id FROM xp_events WHERE user_id = ? AND type = ? AND ref_id = ?',
    [userId, type, String(refId)]
  );
  if (existing.length > 0) return { awarded: 0, duplicate: true };

  if (Number.isFinite(dailyCap)) {
    const [today] = await db.query(
      `SELECT COALESCE(SUM(amount), 0) AS total
       FROM xp_events
       WHERE user_id = ? AND type = ? AND created_at >= CURDATE()`,
      [userId, type]
    );
    const spent = Number(today[0]?.total || 0);
    if (spent >= dailyCap) return { awarded: 0, capped: true };
    amount = Math.min(amount, dailyCap - spent);
  }

  if (amount <= 0) return { awarded: 0, capped: true };

  try {
    await db.query(
      'INSERT INTO xp_events (user_id, type, ref_id, amount) VALUES (?, ?, ?, ?)',
      [userId, type, String(refId), amount]
    );
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return { awarded: 0, duplicate: true };
    throw error;
  }

  await db.query(
    'UPDATE user_stats SET total_xp = total_xp + ? WHERE user_id = ?',
    [amount, userId]
  );
  return { awarded: amount };
}

async function unlockAchievement(userId, code) {
  const [rows] = await db.query(
    'SELECT id, xp_reward FROM achievements WHERE code = ?',
    [code]
  );
  if (rows.length === 0) return null;

  const achievement = rows[0];
  const [result] = await db.query(
    'INSERT IGNORE INTO user_achievements (user_id, achievement_id) VALUES (?, ?)',
    [userId, achievement.id]
  );
  if (result.affectedRows !== 1) return null;

  if (achievement.xp_reward > 0) {
    await awardEvent(userId, 'achievement', `${code}:${userId}`, achievement.xp_reward, Infinity);
  }
  return code;
}

async function evaluateAchievements(userId, type) {
  const unlocked = [];

  if (type === 'anime_completed') {
    const [rows] = await db.query(
      "SELECT COUNT(*) AS count FROM xp_events WHERE user_id = ? AND type = 'anime_completed'",
      [userId]
    );
    const completed = Number(rows[0]?.count || 0);
    if (completed >= 1) {
      const code = await unlockAchievement(userId, 'first_completed');
      if (code) unlocked.push(code);
    }
    if (completed >= 5) {
      const code = await unlockAchievement(userId, 'five_completed');
      if (code) unlocked.push(code);
    }
  } else if (type === 'anime_rated') {
    const code = await unlockAchievement(userId, 'first_rating');
    if (code) unlocked.push(code);
  } else if (type === 'episode_rated') {
    const code = await unlockAchievement(userId, 'first_episode_rating');
    if (code) unlocked.push(code);
  } else if (type === 'streaming_set') {
    const code = await unlockAchievement(userId, 'first_streaming');
    if (code) unlocked.push(code);
  }

  return unlocked;
}

async function awardXp(userId, type, refId) {
  const rule = XP_RULES[type];
  if (!rule) return { awarded: 0 };

  try {
    await ensureUserStats(userId);
    const result = await awardEvent(userId, type, refId, rule.amount, rule.dailyCap);
    let unlocked = [];
    try {
      unlocked = await evaluateAchievements(userId, type);
    } catch (error) {
      console.warn('⚠️ Error evaluando logros:', error.message);
    }
    return { ...result, unlocked };
  } catch (error) {
    console.error('⚠️ Error otorgando XP:', error.message);
    return { awarded: 0, error: true };
  }
}

async function getProgress(userId) {
  const [rows] = await db.query('SELECT total_xp FROM user_stats WHERE user_id = ?', [userId]);
  return calculateProgress(rows[0]?.total_xp || 0);
}

module.exports = {
  XP_PER_LEVEL,
  XP_RULES,
  calculateProgress,
  awardXp,
  ensureUserStats,
  getProgress
};

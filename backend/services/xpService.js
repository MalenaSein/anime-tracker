const db = require('../config/database');
const logger = require('../utils/logger');

const XP_PER_LEVEL = 100;

const SEASONS = ['WINTER', 'SPRING', 'SUMMER', 'FALL'];

const APP_TIMEZONE = process.env.SCHEDULER_TIMEZONE || 'America/Argentina/Buenos_Aires';

function getLocalDateKey(date = new Date(), timeZone = APP_TIMEZONE) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);
  const value = (type) => parts.find((part) => part.type === type)?.value;
  return `${value('year')}-${value('month')}-${value('day')}`;
}

function shiftDateKey(dateKey, days) {
  const [year, month, day] = dateKey.split('-').map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  const pad = (value) => String(value).padStart(2, '0');
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`;
}

function normalizeDateKey(value) {
  if (!value) return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === 'string') {
    const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
    return match ? match[1] : null;
  }
  return null;
}

function calculateStreakUpdate(row, todayKey) {
  const last = normalizeDateKey(row?.last_activity_date);
  const current = Math.max(0, Number(row?.current_streak) || 0);
  const longest = Math.max(0, Number(row?.longest_streak) || 0);
  const yesterday = shiftDateKey(todayKey, -1);

  let nextCurrent;
  if (last === todayKey) {
    nextCurrent = Math.max(1, current);
  } else if (last === yesterday) {
    nextCurrent = current + 1;
  } else {
    nextCurrent = 1;
  }

  return {
    currentStreak: nextCurrent,
    longestStreak: Math.max(longest, nextCurrent),
    lastActivityDate: todayKey
  };
}

function calculateEffectiveStreak(row, todayKey) {
  const last = normalizeDateKey(row?.last_activity_date);
  const yesterday = shiftDateKey(todayKey, -1);
  if (last !== todayKey && last !== yesterday) return 0;
  return Math.max(0, Number(row?.current_streak) || 0);
}

// Temporada de anime actual (trimestre) y su año. AniList usa WINTER/SPRING/
// SUMMER/FALL; el trimestre se calcula por mes en UTC para no depender del TZ.
function currentSeason(date = new Date()) {
  return {
    season: SEASONS[Math.floor(date.getUTCMonth() / 3)],
    year: date.getUTCFullYear()
  };
}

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
    if (completed >= 10) {
      const code = await unlockAchievement(userId, 'ten_completed');
      if (code) unlocked.push(code);
    }
  } else if (type === 'anime_rated') {
    const code = await unlockAchievement(userId, 'first_rating');
    if (code) unlocked.push(code);

    const [rows] = await db.query(
      "SELECT COUNT(DISTINCT ref_id) AS count FROM xp_events WHERE user_id = ? AND type = 'anime_rated'",
      [userId]
    );
    if (Number(rows[0]?.count || 0) >= 25) {
      const ratingsCode = await unlockAchievement(userId, 'ratings_25');
      if (ratingsCode) unlocked.push(ratingsCode);
    }
  } else if (type === 'episode_rated') {
    const code = await unlockAchievement(userId, 'first_episode_rating');
    if (code) unlocked.push(code);
  } else if (type === 'streaming_set') {
    const code = await unlockAchievement(userId, 'first_streaming');
    if (code) unlocked.push(code);
  }

  return unlocked;
}

async function touchStreak(userId, now = new Date()) {
  await ensureUserStats(userId);
  const todayKey = getLocalDateKey(now);
  const [rows] = await db.query(
    `SELECT current_streak, longest_streak, last_activity_date
     FROM user_stats WHERE user_id = ?`,
    [userId]
  );
  const next = calculateStreakUpdate(rows[0], todayKey);
  await db.query(
    `UPDATE user_stats
     SET current_streak = ?, longest_streak = ?, last_activity_date = ?, updated_at = CURRENT_TIMESTAMP
     WHERE user_id = ?`,
    [next.currentStreak, next.longestStreak, next.lastActivityDate, userId]
  );
  return next;
}

async function recordActivity(userId, now = new Date()) {
  try {
    return await touchStreak(userId, now);
  } catch (error) {
    logger.warn('⚠️ Error registrando actividad diaria:', error.message);
    return null;
  }
}

// Recalcula los contadores derivados de la lista de animes del usuario.
async function refreshDerivedStats(userId) {
  await ensureUserStats(userId);
  await db.query(
    `UPDATE user_stats us
     SET episodes_watched = COALESCE((SELECT SUM(capitulos_vistos) FROM animes WHERE user_id = ?), 0),
         animes_completed = COALESCE((SELECT COUNT(*) FROM animes WHERE user_id = ? AND estado = 'completado'), 0),
         updated_at = CURRENT_TIMESTAMP
     WHERE us.user_id = ?`,
    [userId, userId, userId]
  );
}

// Logros que dependen de tener animes de la temporada de emisión actual.
async function evaluateSeasonAchievements(userId) {
  const unlocked = [];
  const { season, year } = currentSeason();

  const [rows] = await db.query(
    `SELECT COUNT(*) AS total,
            COALESCE(SUM(estado = 'completado'), 0) AS completed
     FROM animes
     WHERE user_id = ? AND season = ? AND season_year = ?`,
    [userId, season, year]
  );

  const total = Number(rows[0]?.total || 0);
  const completed = Number(rows[0]?.completed || 0);

  if (total >= 1) {
    const code = await unlockAchievement(userId, 'season_current_first');
    if (code) unlocked.push(code);
  }
  if (total >= 3) {
    const code = await unlockAchievement(userId, 'season_current_three');
    if (code) unlocked.push(code);
  }
  if (total >= 5) {
    const code = await unlockAchievement(userId, 'season_current_five');
    if (code) unlocked.push(code);
  }
  if (completed >= 1) {
    const code = await unlockAchievement(userId, 'season_current_completed');
    if (code) unlocked.push(code);
  }

  return unlocked;
}

// Logros que dependen de contadores acumulados o del perfil completo.
async function evaluateStatAchievements(userId) {
  const unlocked = [];

  const [stats] = await db.query(
    'SELECT episodes_watched, longest_streak FROM user_stats WHERE user_id = ?',
    [userId]
  );
  const stat = stats[0] || {};

  if (Number(stat.episodes_watched) >= 100) {
    const code = await unlockAchievement(userId, 'episodes_100');
    if (code) unlocked.push(code);
  }
  if (Number(stat.longest_streak) >= 30) {
    const code = await unlockAchievement(userId, 'streak_30');
    if (code) unlocked.push(code);
  }

  const [profiles] = await db.query(
    'SELECT bio, avatar_url, favorite_anime_id FROM user_profiles WHERE user_id = ?',
    [userId]
  );
  const profile = profiles[0];
  if (profile && profile.bio && profile.avatar_url && profile.favorite_anime_id) {
    const code = await unlockAchievement(userId, 'profile_complete');
    if (code) unlocked.push(code);
  }

  unlocked.push(...await evaluateSeasonAchievements(userId));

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
      logger.warn('⚠️ Error evaluando logros:', error.message);
    }
    if (result.awarded > 0) {
      try {
        await refreshDerivedStats(userId);
      } catch (error) {
        logger.warn('⚠️ Error recalculando estadísticas:', error.message);
      }
    }
    try {
      unlocked = unlocked.concat(await evaluateStatAchievements(userId));
    } catch (error) {
      logger.warn('⚠️ Error evaluando logros de estadísticas:', error.message);
    }
    return { ...result, unlocked };
  } catch (error) {
    logger.error('⚠️ Error otorgando XP:', error.message);
    return { awarded: 0, error: true };
  }
}

async function getProgress(userId, now = new Date()) {
  const [rows] = await db.query(
    `SELECT total_xp, episodes_watched, animes_completed, current_streak,
            longest_streak, last_activity_date
     FROM user_stats WHERE user_id = ?`,
    [userId]
  );
  const row = rows[0] || {};
  const todayKey = getLocalDateKey(now);
  return {
    ...calculateProgress(row.total_xp || 0),
    episodesWatched: Number(row.episodes_watched || 0),
    animesCompleted: Number(row.animes_completed || 0),
    currentStreak: calculateEffectiveStreak(row, todayKey),
    longestStreak: Number(row.longest_streak || 0)
  };
}

module.exports = {
  XP_PER_LEVEL,
  XP_RULES,
  calculateProgress,
  awardXp,
  ensureUserStats,
  getProgress,
  touchStreak,
  recordActivity,
  refreshDerivedStats,
  currentSeason,
  evaluateStatAchievements,
  evaluateSeasonAchievements,
  getLocalDateKey,
  calculateStreakUpdate,
  calculateEffectiveStreak
};

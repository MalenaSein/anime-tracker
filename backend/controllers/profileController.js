const db = require('../config/database');
const { toInteger, isNonEmptyString, isValidHttpsUrl } = require('../utils/validation');
const { sendDbErrorOr500 } = require('../utils/dbErrors');
const { getProgress, ensureUserStats, evaluateStatAchievements } = require('../services/xpService');
const { clearLanguageCache } = require('../services/notificationService');
const { t, resolveLanguage, SUPPORTED_LANGUAGES } = require('../i18n');
const {
  parseImageDataUrl,
  saveAvatar,
  saveBanner,
  isLocalAvatarUrl,
  isLocalBannerUrl,
  deleteLocalAvatarUrl,
  deleteLocalBannerUrl,
  MAX_AVATAR_BYTES,
  MAX_BANNER_BYTES
} = require('../utils/avatarStorage');
const logger = require('../utils/logger');

const ACCENT_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

async function ensureProfile(userId) {
  await db.query('INSERT IGNORE INTO user_profiles (user_id) VALUES (?)', [userId]);
  await ensureUserStats(userId);
}

async function fetchAchievements(userId) {
  const [rows] = await db.query(
    `SELECT ac.code, ac.nombre, ac.descripcion, ac.xp_reward,
            ua.unlocked_at
     FROM achievements ac
     LEFT JOIN user_achievements ua
       ON ua.achievement_id = ac.id AND ua.user_id = ?
     ORDER BY ac.id ASC`,
    [userId]
  );

  return rows.map((row) => ({
    code: row.code,
    nombre: row.nombre,
    descripcion: row.descripcion,
    xp_reward: row.xp_reward,
    unlocked: Boolean(row.unlocked_at),
    unlocked_at: row.unlocked_at || null
  }));
}

async function fetchProfile(userId) {
  const [rows] = await db.query(
    `SELECT p.user_id, p.bio, p.avatar_url, p.banner_url, p.accent_color,
            p.favorite_anime_id, p.is_public,
            a.nombre AS favorite_anime_nombre
     FROM user_profiles p
     LEFT JOIN animes a ON a.id = p.favorite_anime_id AND a.user_id = p.user_id
     WHERE p.user_id = ?`,
    [userId]
  );
  const row = rows[0] || null;
  return row ? { ...row, is_public: Boolean(row.is_public) } : null;
}

async function fetchTopGenre(userId) {
  const [rows] = await db.query(
    `SELECT generos FROM animes
     WHERE user_id = ? AND generos IS NOT NULL AND TRIM(generos) <> ''`,
    [userId]
  );

  const genreCounts = new Map();
  for (const row of rows) {
    const seen = new Set();
    String(row.generos || '').split(',').forEach((rawGenre) => {
      const name = rawGenre.trim();
      if (!name) return;
      const key = name.toLocaleLowerCase('es');
      if (seen.has(key)) return;
      seen.add(key);
      const existing = genreCounts.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        genreCounts.set(key, { name, count: 1 });
      }
    });
  }

  const top = [...genreCounts.values()]
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'es'))[0];
  return top ? top.name : null;
}

async function buildFullProfile(userId) {
  const [profile, progress, achievements, topGenre] = await Promise.all([
    fetchProfile(userId),
    getProgress(userId),
    fetchAchievements(userId),
    fetchTopGenre(userId)
  ]);
  return { profile, progress: { ...progress, topGenre }, achievements };
}

exports.getMyProfile = async (req, res) => {
  try {
    await ensureProfile(req.user.id);
    res.json(await buildFullProfile(req.user.id));
  } catch (error) {
    logger.error('❌ Error obteniendo perfil:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.updateMyProfile = async (req, res) => {
  try {
    const userId = req.user.id;
    await ensureProfile(userId);
    const current = await fetchProfile(userId);
    const body = req.body || {};

    let bio = current?.bio ?? null;
    if (body.bio !== undefined) {
      if (body.bio !== null && typeof body.bio !== 'string') {
        return res.status(400).json({ error: 'La bio debe ser texto' });
      }
      const trimmed = typeof body.bio === 'string' ? body.bio.trim() : '';
      if (trimmed.length > 160) {
        return res.status(400).json({ error: 'La bio no puede superar los 160 caracteres' });
      }
      bio = trimmed || null;
    }

    let avatarUrl = current?.avatar_url ?? null;
    if (body.avatar_url !== undefined) {
      if (body.avatar_url === null || body.avatar_url === '') {
        avatarUrl = null;
      } else if (typeof body.avatar_url !== 'string' ||
        (!isValidHttpsUrl(body.avatar_url) && !isLocalAvatarUrl(body.avatar_url))) {
        return res.status(400).json({ error: 'La URL del avatar debe ser https válida' });
      } else {
        avatarUrl = body.avatar_url.trim();
      }
    }

    let bannerUrl = current?.banner_url ?? null;
    if (body.banner_url !== undefined) {
      if (body.banner_url === null || body.banner_url === '') {
        bannerUrl = null;
      } else if (typeof body.banner_url !== 'string' ||
        (!isValidHttpsUrl(body.banner_url) && !isLocalBannerUrl(body.banner_url))) {
        return res.status(400).json({ error: 'La URL del banner debe ser https válida' });
      } else {
        bannerUrl = body.banner_url.trim();
      }
    }

    let accentColor = current?.accent_color || '#8e3a4b';
    if (body.accent_color !== undefined) {
      if (typeof body.accent_color !== 'string' || !ACCENT_COLOR_REGEX.test(body.accent_color.trim())) {
        return res.status(400).json({ error: 'El color debe tener formato hexadecimal #RRGGBB' });
      }
      accentColor = body.accent_color.trim();
    }

    let favoriteAnimeId = current?.favorite_anime_id ?? null;
    if (body.favorite_anime_id !== undefined) {
      if (body.favorite_anime_id === null || body.favorite_anime_id === '') {
        favoriteAnimeId = null;
      } else {
        const candidate = toInteger(body.favorite_anime_id);
        if (candidate === null || candidate < 1) {
          return res.status(400).json({ error: 'Anime favorito inválido' });
        }
        const [owned] = await db.query(
          'SELECT id FROM animes WHERE id = ? AND user_id = ?',
          [candidate, userId]
        );
        if (owned.length === 0) {
          return res.status(400).json({ error: 'El anime favorito debe estar en tu lista' });
        }
        favoriteAnimeId = candidate;
      }
    }

    let isPublic = Boolean(current?.is_public);
    if (body.is_public !== undefined) {
      if (typeof body.is_public !== 'boolean') {
        return res.status(400).json({ error: 'is_public debe ser booleano' });
      }
      isPublic = body.is_public;
    }

    await db.query(
      `UPDATE user_profiles
       SET bio = ?, avatar_url = ?, banner_url = ?, accent_color = ?, favorite_anime_id = ?, is_public = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE user_id = ?`,
      [bio, avatarUrl, bannerUrl, accentColor, favoriteAnimeId, isPublic, userId]
    );

    // Si cambió alguna imagen, borramos el archivo local anterior.
    const previousAvatar = current?.avatar_url ?? null;
    if (previousAvatar && previousAvatar !== avatarUrl) {
      deleteLocalAvatarUrl(previousAvatar);
    }
    const previousBanner = current?.banner_url ?? null;
    if (previousBanner && previousBanner !== bannerUrl) {
      deleteLocalBannerUrl(previousBanner);
    }

    try {
      await evaluateStatAchievements(userId);
    } catch (error) {
      logger.warn('⚠️ No se pudieron evaluar los logros del perfil:', error.message);
    }

    res.json(await buildFullProfile(userId));
  } catch (error) {
    logger.error('❌ Error actualizando perfil:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.getPublicProfile = async (req, res) => {
  try {
    const username = typeof req.params.username === 'string' ? req.params.username.trim() : '';
    if (!isNonEmptyString(username) || username.length > 50) {
      return res.status(400).json({ error: 'Usuario inválido' });
    }

    const [rows] = await db.query(
      `SELECT u.id, u.username, p.bio, p.avatar_url, p.banner_url, p.accent_color,
              p.favorite_anime_id, p.is_public,
              a.nombre AS favorite_anime_nombre
       FROM usuarios u
       LEFT JOIN user_profiles p ON p.user_id = u.id
       LEFT JOIN animes a ON a.id = p.favorite_anime_id AND a.user_id = u.id
       WHERE u.username = ?`,
      [username]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Perfil no encontrado' });
    }
    if (!rows[0].is_public) {
      return res.status(403).json({ error: 'Este perfil es privado', code: 'PROFILE_PRIVATE' });
    }

    const row = rows[0];
    const profile = {
      user_id: row.id,
      username: row.username,
      bio: row.bio,
      avatar_url: row.avatar_url,
      banner_url: row.banner_url || null,
      accent_color: row.accent_color,
      favorite_anime_id: row.favorite_anime_id,
      favorite_anime_nombre: row.favorite_anime_nombre,
      is_public: Boolean(row.is_public)
    };
    const [progress, topGenre] = await Promise.all([
      getProgress(row.id),
      fetchTopGenre(row.id)
    ]);
    const achievements = (await fetchAchievements(row.id)).filter((item) => item.unlocked);

    const [reviews] = await db.query(
      `SELECT id, nombre, imagen_url, tipo, estado, capitulos_vistos, calificacion, nota, updated_at
       FROM animes
       WHERE user_id = ? AND nota IS NOT NULL AND TRIM(nota) <> ''
       ORDER BY updated_at DESC
       LIMIT 20`,
      [row.id]
    );

    res.json({ profile, progress: { ...progress, topGenre }, achievements, reviews: reviews || [] });
  } catch (error) {
    logger.error('❌ Error obteniendo perfil público:', error);
    return sendDbErrorOr500(res, error);
  }
};

async function uploadProfileImage(req, res, { column, save, maxBytes }) {
  const userId = req.user.id;
  await ensureProfile(userId);

  const parsed = parseImageDataUrl(req.body?.image, maxBytes);
  if (!parsed) {
    const megabytes = Math.max(1, Math.round(maxBytes / (1024 * 1024)));
    return res.status(400).json({
      error: `Imagen inválida. Usá PNG, JPG o WebP (base64) de hasta ${megabytes} MB`
    });
  }

  const current = await fetchProfile(userId);
  const nextUrl = await save(userId, parsed.buffer, parsed.ext);
  const previousUrl = current?.[column] ?? null;

  await db.query(
    `UPDATE user_profiles SET ${column} = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?`,
    [nextUrl, userId]
  );

  if (previousUrl && previousUrl !== nextUrl) {
    if (column === 'banner_url') deleteLocalBannerUrl(previousUrl);
    else deleteLocalAvatarUrl(previousUrl);
  }

  res.json(await buildFullProfile(userId));
}

exports.uploadAvatar = async (req, res) => {
  try {
    return await uploadProfileImage(req, res, {
      column: 'avatar_url',
      save: saveAvatar,
      maxBytes: MAX_AVATAR_BYTES
    });
  } catch (error) {
    logger.error('❌ Error subiendo avatar:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.uploadBanner = async (req, res) => {
  try {
    return await uploadProfileImage(req, res, {
      column: 'banner_url',
      save: saveBanner,
      maxBytes: MAX_BANNER_BYTES
    });
  } catch (error) {
    logger.error('❌ Error subiendo banner:', error);
    return sendDbErrorOr500(res, error);
  }
};

async function removeProfileImage(req, res, { column }) {
  const userId = req.user.id;
  await ensureProfile(userId);

  const current = await fetchProfile(userId);
  const previousUrl = current?.[column] ?? null;

  await db.query(
    `UPDATE user_profiles SET ${column} = NULL, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?`,
    [userId]
  );

  if (previousUrl) {
    if (column === 'banner_url') deleteLocalBannerUrl(previousUrl);
    else deleteLocalAvatarUrl(previousUrl);
  }

  res.json(await buildFullProfile(userId));
}

exports.deleteAvatar = async (req, res) => {
  try {
    return await removeProfileImage(req, res, { column: 'avatar_url' });
  } catch (error) {
    logger.error('❌ Error eliminando avatar:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.deleteBanner = async (req, res) => {
  try {
    return await removeProfileImage(req, res, { column: 'banner_url' });
  } catch (error) {
    logger.error('❌ Error eliminando banner:', error);
    return sendDbErrorOr500(res, error);
  }
};

// Idiomas soportados por la app. La columna es VARCHAR(5) pero solo aceptamos
// estos valores para no guardar basura desde el cliente.
exports.updateMyLanguage = async (req, res) => {
  try {
    const userId = req.user.id;
    const raw = typeof req.body?.language === 'string' ? req.body.language.trim().toLowerCase() : '';
    const base = raw.split(/[-_]/)[0];

    if (!SUPPORTED_LANGUAGES.includes(base)) {
      return res.status(400).json({ error: t(resolveLanguage(req), 'errors.common.invalidLanguage') });
    }

    await ensureProfile(userId);
    await db.query(
      'UPDATE user_profiles SET language = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?',
      [base, userId]
    );
    clearLanguageCache(userId);

    res.json({ language: base });
  } catch (error) {
    logger.error('❌ Error actualizando idioma:', error);
    return sendDbErrorOr500(res, error);
  }
};

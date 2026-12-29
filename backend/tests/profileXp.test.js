const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('os');
const path = require('path');
const fs = require('fs');

process.env.UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'anime-profile-'));
process.env.PUBLIC_UPLOAD_PATH = '/uploads';

const db = require('../config/database');
const xpService = require('../services/xpService');
const profileController = require('../controllers/profileController');

function createRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
}

function mockQuery(handler) {
  const original = db.query;
  db.query = handler;
  return () => {
    db.query = original;
  };
}


function createProfileState(overrides = {}) {
  return {
    user_id: 1,
    bio: null,
    avatar_url: null,
    banner_url: null,
    accent_color: '#8e3a4b',
    favorite_anime_id: null,
    is_public: false,
    ...overrides
  };
}

function mockProfileQueries(state) {
  return mockQuery(async (sql, params) => {
    if (sql.startsWith('INSERT IGNORE INTO user_profiles')) return [{}];
    if (sql.startsWith('INSERT IGNORE INTO user_stats')) return [{}];
    if (sql.includes('FROM user_profiles p')) {
      return [[{ ...state, favorite_anime_nombre: null }]];
    }
    if (sql.includes('SELECT bio, avatar_url, favorite_anime_id FROM user_profiles')) {
      return [[state]];
    }
    if (sql.includes('SELECT episodes_watched, longest_streak FROM user_stats')) {
      return [[{ episodes_watched: 0, longest_streak: 0 }]];
    }
    if (sql.includes('FROM user_stats')) {
      return [[{ total_xp: 0, episodes_watched: 0, animes_completed: 0, current_streak: 0, longest_streak: 0 }]];
    }
    if (sql.includes('SELECT generos FROM animes')) return [[{ generos: 'Shonen, Acción' }, { generos: 'Shonen' }]];
    if (sql.includes('FROM achievements ac')) return [[]];
    if (sql.includes('SELECT id, xp_reward FROM achievements')) return [[]];
    if (sql.startsWith('INSERT INTO media')) return [{ insertId: 1 }];
    if (sql.startsWith('DELETE FROM media')) {
      if (Array.isArray(state.mediaDeletes)) state.mediaDeletes.push(params[0]);
      return [{}];
    }
    if (sql.startsWith('UPDATE user_profiles')) {
      if (/SET banner_url = NULL/.test(sql)) state.banner_url = null;
      else if (sql.includes('SET banner_url = ?')) state.banner_url = params[0];
      if (/SET avatar_url = NULL/.test(sql)) state.avatar_url = null;
      else if (sql.includes('SET avatar_url = ?')) state.avatar_url = params[0];
      if (sql.includes('SET bio = ?')) {
        const [bio, avatarUrl, bannerUrl, accentColor, favoriteAnimeId, isPublic] = params;
        state.bio = bio;
        state.avatar_url = avatarUrl;
        state.banner_url = bannerUrl;
        state.accent_color = accentColor;
        state.favorite_anime_id = favoriteAnimeId;
        state.is_public = isPublic;
      }
      return [{}];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });
}

test('calculateProgress calcula nivel y progreso con 100 XP por nivel', () => {
  assert.deepEqual(xpService.calculateProgress(0), {
    totalXp: 0, level: 1, xpIntoLevel: 0, xpForNextLevel: 100
  });
  assert.deepEqual(xpService.calculateProgress(250), {
    totalXp: 250, level: 3, xpIntoLevel: 50, xpForNextLevel: 100
  });
  assert.equal(xpService.calculateProgress(-5).totalXp, 0);
});

test('awardXp es idempotente por tipo y referencia', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.startsWith('INSERT IGNORE INTO user_stats')) return [{}];
    if (sql.includes('SELECT id FROM xp_events WHERE user_id = ? AND type = ? AND ref_id = ?')) {
      return [[{ id: 9 }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const result = await xpService.awardXp(1, 'anime_rated', 3);
    assert.equal(result.awarded, 0);
    assert.equal(result.duplicate, true);
  } finally {
    restoreDb();
  }
});

test('awardXp respeta el tope diario por tipo', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.startsWith('INSERT IGNORE INTO user_stats')) return [{}];
    if (sql.includes('SELECT id FROM xp_events WHERE user_id = ? AND type = ? AND ref_id = ?')) return [[]];
    if (sql.includes('COALESCE(SUM(amount), 0)')) return [[{ total: 200 }]];
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const result = await xpService.awardXp(1, 'anime_completed', 10);
    assert.equal(result.awarded, 0);
    assert.equal(result.capped, true);
  } finally {
    restoreDb();
  }
});

test('awardXp guarda el evento y suma XP', async () => {
  let inserted;
  let updated;
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.startsWith('INSERT IGNORE INTO user_stats')) return [{}];
    if (sql.includes('SELECT id FROM xp_events WHERE user_id = ? AND type = ? AND ref_id = ?')) return [[]];
    if (sql.includes('COALESCE(SUM(amount), 0)')) return [[{ total: 0 }]];
    if (sql.startsWith('INSERT INTO xp_events')) {
      inserted = params;
      return [{ insertId: 1 }];
    }
    if (sql.startsWith('UPDATE user_stats SET total_xp')) {
      updated = params;
      return [{}];
    }
    if (sql.includes('SELECT id, xp_reward FROM achievements')) return [[]];
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const result = await xpService.awardXp(1, 'anime_rated', 4);
    assert.equal(result.awarded, 15);
    assert.deepEqual(inserted, [1, 'anime_rated', '4', 15]);
    assert.deepEqual(updated, [15, 1]);
  } finally {
    restoreDb();
  }
});

test('getMyProfile devuelve perfil, nivel y logros', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.startsWith('INSERT IGNORE INTO user_profiles')) return [{}];
    if (sql.startsWith('INSERT IGNORE INTO user_stats')) return [{}];
    if (sql.includes('FROM user_profiles p')) {
      return [[{
        user_id: 1,
        bio: 'Me gusta el anime',
        avatar_url: null,
        accent_color: '#8e3a4b',
        favorite_anime_id: 2,
        is_public: 1,
        favorite_anime_nombre: 'Naruto'
      }]];
    }
    if (sql.includes('FROM user_stats')) {
      return [[{
        total_xp: 120,
        episodes_watched: 42,
        animes_completed: 3,
        current_streak: 2,
        longest_streak: 5
      }]];
    }
    if (sql.includes('SELECT generos FROM animes')) {
      return [[{ generos: 'Shonen, Acción' }, { generos: 'Shonen' }]];
    }
    if (sql.includes('FROM achievements ac')) {
      return [[{
        code: 'first_completed',
        nombre: 'Primer final',
        descripcion: 'Completaste tu primer anime',
        xp_reward: 50,
        unlocked_at: '2026-01-01'
      }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await profileController.getMyProfile({ user: { id: 1 } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.profile.favorite_anime_nombre, 'Naruto');
    assert.equal(res.body.profile.is_public, true);
    assert.equal(res.body.progress.level, 2);
    assert.equal(res.body.progress.topGenre, 'Shonen');
    assert.equal(res.body.achievements[0].unlocked, true);
  } finally {
    restoreDb();
  }
});

test('getMyProfile calcula el género más visto sin duplicar géneros del mismo anime', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.startsWith('INSERT IGNORE INTO user_profiles')) return [{}];
    if (sql.startsWith('INSERT IGNORE INTO user_stats')) return [{}];
    if (sql.includes('FROM user_profiles p')) {
      return [[{ user_id: 1, is_public: 1, favorite_anime_nombre: null }]];
    }
    if (sql.includes('FROM user_stats')) {
      return [[{ total_xp: 0, episodes_watched: 0, animes_completed: 0, current_streak: 0, longest_streak: 0 }]];
    }
    if (sql.includes('SELECT generos FROM animes')) {
      return [[
        { generos: 'Shonen, Acción' },
        { generos: 'shonen, Acción, Shonen' },
        { generos: 'Shonen' },
        { generos: null }
      ]];
    }
    if (sql.includes('FROM achievements ac')) return [[]];
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await profileController.getMyProfile({ user: { id: 1 } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.progress.topGenre, 'Shonen');
  } finally {
    restoreDb();
  }
});

test('updateMyProfile valida bio, avatar y color', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.startsWith('INSERT IGNORE INTO user_profiles')) return [{}];
    if (sql.startsWith('INSERT IGNORE INTO user_stats')) return [{}];
    if (sql.includes('FROM user_profiles p')) {
      return [[{
        user_id: 1, bio: null, avatar_url: null, accent_color: '#8e3a4b',
        favorite_anime_id: null, is_public: false
      }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const invalidBodies = [
      { bio: 'a'.repeat(161) },
      { avatar_url: 'http://inseguro.example/foto.jpg' },
      { accent_color: 'rojo' }
    ];

    for (const body of invalidBodies) {
      const res = createRes();
      await profileController.updateMyProfile({ user: { id: 1 }, body }, res);
      assert.equal(res.statusCode, 400);
    }
  } finally {
    restoreDb();
  }
});

test('getPublicProfile distingue perfil privado (403) de inexistente (404)', async () => {
  const restorePrivate = mockQuery(async (sql) => {
    if (sql.includes('FROM usuarios u')) {
      return [[{ id: 1, username: 'privado', is_public: false }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await profileController.getPublicProfile({ params: { username: 'privado' } }, res);
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.error, 'Este perfil es privado');
    assert.equal(res.body.code, 'PROFILE_PRIVATE');
  } finally {
    restorePrivate();
  }

  const restoreMissing = mockQuery(async (sql) => {
    if (sql.includes('FROM usuarios u')) {
      return [[]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await profileController.getPublicProfile({ params: { username: 'nadie' } }, res);
    assert.equal(res.statusCode, 404);
  } finally {
    restoreMissing();
  }
});

test('refreshDerivedStats inicializa la fila y recalcula episodios y completados', async () => {
  const calls = [];
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.startsWith('INSERT IGNORE INTO user_stats')) {
      calls.push({ sql: 'insert' });
      return [{}];
    }
    if (sql.includes('UPDATE user_stats us')) {
      calls.push({ sql: 'update', params });
      return [{}];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    await xpService.refreshDerivedStats(7);
    assert.deepEqual(calls.map((call) => call.sql), ['insert', 'update']);
    assert.deepEqual(calls[1].params, [7, 7, 7]);
  } finally {
    restoreDb();
  }
});

test('evaluateStatAchievements desbloquea logros por estadísticas y perfil', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('SELECT episodes_watched, longest_streak FROM user_stats')) {
      return [[{ episodes_watched: 120, longest_streak: 35 }]];
    }
    if (sql.includes('FROM animes') && sql.includes("estado = 'completado'")) {
      return [[{ total: 0, completed: 0 }]];
    }
    if (sql.includes('FROM user_profiles WHERE user_id')) {
      return [[{ bio: 'Fan', avatar_url: 'https://a.b/c.png', favorite_anime_id: 2 }]];
    }
    if (sql.includes('SELECT id, xp_reward FROM achievements')) return [[{ id: 1, xp_reward: 50 }]];
    if (sql.startsWith('INSERT IGNORE INTO user_achievements')) return [{ affectedRows: 1 }];
    if (sql.startsWith('SELECT id FROM xp_events')) return [[]];
    if (sql.startsWith('INSERT INTO xp_events')) return [{ insertId: 1 }];
    if (sql.startsWith('UPDATE user_stats SET total_xp')) return [{}];
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const unlocked = await xpService.evaluateStatAchievements(7);
    assert.deepEqual(unlocked.sort(), ['episodes_100', 'profile_complete', 'streak_30']);
  } finally {
    restoreDb();
  }
});

test('calculateStreakUpdate avanza por día consecutivo, no duplica el mismo día y reinicia tras un hueco', () => {
  const today = '2026-12-29';
  assert.deepEqual(
    xpService.calculateStreakUpdate({ current_streak: 0, longest_streak: 0, last_activity_date: null }, today),
    { currentStreak: 1, longestStreak: 1, lastActivityDate: today }
  );
  assert.deepEqual(
    xpService.calculateStreakUpdate({ current_streak: 3, longest_streak: 3, last_activity_date: today }, today),
    { currentStreak: 3, longestStreak: 3, lastActivityDate: today }
  );
  assert.deepEqual(
    xpService.calculateStreakUpdate({ current_streak: 3, longest_streak: 3, last_activity_date: '2026-12-28' }, today),
    { currentStreak: 4, longestStreak: 4, lastActivityDate: today }
  );
  assert.deepEqual(
    xpService.calculateStreakUpdate({ current_streak: 3, longest_streak: 7, last_activity_date: '2026-12-20' }, today),
    { currentStreak: 1, longestStreak: 7, lastActivityDate: today }
  );
});

test('getLocalDateKey usa la zona horaria configurada y no UTC', () => {
  assert.equal(
    xpService.getLocalDateKey(new Date('2026-01-02T01:00:00Z'), 'America/Argentina/Buenos_Aires'),
    '2026-01-01'
  );
});

test('touchStreak actualiza la racha según la fecha local', async () => {
  let updateParams;
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.startsWith('INSERT IGNORE INTO user_stats')) return [{}];
    if (sql.includes('SELECT current_streak, longest_streak, last_activity_date')) {
      return [[{ current_streak: 2, longest_streak: 4, last_activity_date: '2026-12-28' }]];
    }
    if (sql.includes('SET current_streak = ?')) {
      updateParams = params;
      return [{}];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const result = await xpService.touchStreak(7, new Date('2026-12-29T15:00:00Z'));
    assert.deepEqual(updateParams, [3, 4, '2026-12-29', 7]);
    assert.equal(result.currentStreak, 3);
  } finally {
    restoreDb();
  }
});

test('getProgress muestra racha 0 si la última actividad fue anterior a ayer', async () => {
  const row = {
    total_xp: 120,
    episodes_watched: 42,
    animes_completed: 3,
    current_streak: 5,
    longest_streak: 9,
    last_activity_date: '2026-12-26'
  };
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('FROM user_stats WHERE user_id = ?')) return [[row]];
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const stale = await xpService.getProgress(1, new Date('2026-12-29T15:00:00Z'));
    assert.equal(stale.currentStreak, 0);
    assert.equal(stale.longestStreak, 9);

    row.last_activity_date = '2026-12-28';
    const active = await xpService.getProgress(1, new Date('2026-12-29T15:00:00Z'));
    assert.equal(active.currentStreak, 5);
  } finally {
    restoreDb();
  }
});

test('currentSeason calcula la temporada por trimestre', () => {
  assert.deepEqual(xpService.currentSeason(new Date('2026-01-15T12:00:00Z')), { season: 'WINTER', year: 2026 });
  assert.deepEqual(xpService.currentSeason(new Date('2026-04-01T00:00:00Z')), { season: 'SPRING', year: 2026 });
  assert.deepEqual(xpService.currentSeason(new Date('2026-07-31T23:59:59Z')), { season: 'SUMMER', year: 2026 });
  assert.deepEqual(xpService.currentSeason(new Date('2026-10-01T00:00:00Z')), { season: 'FALL', year: 2026 });
});

test('evaluateSeasonAchievements desbloquea logros según la temporada actual', async () => {
  const { season, year } = xpService.currentSeason();
  let queryParams;

  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.includes('COALESCE(SUM(estado = ')) {
      queryParams = params;
      return [[{ total: 5, completed: 1 }]];
    }
    if (sql.includes('SELECT id, xp_reward FROM achievements')) return [[{ id: 1, xp_reward: 50 }]];
    if (sql.startsWith('INSERT IGNORE INTO user_achievements')) return [{ affectedRows: 1 }];
    if (sql.startsWith('SELECT id FROM xp_events')) return [[]];
    if (sql.startsWith('INSERT INTO xp_events')) return [{ insertId: 1 }];
    if (sql.startsWith('UPDATE user_stats SET total_xp')) return [{}];
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const unlocked = await xpService.evaluateSeasonAchievements(7);
    assert.deepEqual(queryParams, [7, season, year]);
    assert.deepEqual(unlocked.sort(), [
      'season_current_completed',
      'season_current_first',
      'season_current_five',
      'season_current_three'
    ]);
  } finally {
    restoreDb();
  }
});

test('evaluateSeasonAchievements no desbloquea nada si no hay animes de la temporada', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('COALESCE(SUM(estado = ')) return [[{ total: 0, completed: 0 }]];
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const unlocked = await xpService.evaluateSeasonAchievements(7);
    assert.deepEqual(unlocked, []);
  } finally {
    restoreDb();
  }
});

test('updateMyProfile acepta rutas locales propias de avatar y banner', async () => {
  const state = createProfileState();
  const restoreDb = mockProfileQueries(state);

  try {
    const res = createRes();
    await profileController.updateMyProfile({
      user: { id: 1 },
      body: {
        bio: 'Fan',
        avatar_url: '/uploads/avatars/1-abc.png',
        banner_url: '/uploads/banners/1-def.jpg'
      }
    }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(state.avatar_url, '/uploads/avatars/1-abc.png');
    assert.equal(state.banner_url, '/uploads/banners/1-def.jpg');
  } finally {
    restoreDb();
  }
});

test('updateMyProfile rechaza banners http y acepta https', async () => {
  const state = createProfileState();
  const restoreDb = mockProfileQueries(state);

  try {
    const invalid = createRes();
    await profileController.updateMyProfile({
      user: { id: 1 },
      body: { banner_url: 'http://inseguro.example/banner.jpg' }
    }, invalid);
    assert.equal(invalid.statusCode, 400);

    const valid = createRes();
    await profileController.updateMyProfile({
      user: { id: 1 },
      body: { banner_url: 'https://cdn.example/banner.jpg' }
    }, valid);
    assert.equal(valid.statusCode, 200);
    assert.equal(valid.body.profile.banner_url, 'https://cdn.example/banner.jpg');
  } finally {
    restoreDb();
  }
});

test('uploadBanner valida la imagen y guarda el banner', async () => {
  const state = createProfileState();
  const restoreDb = mockProfileQueries(state);

  try {
    const invalid = createRes();
    await profileController.uploadBanner({ user: { id: 1 }, body: { image: 'no-es-imagen' } }, invalid);
    assert.equal(invalid.statusCode, 400);

    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    const dataUrl = `data:image/png;base64,${png.toString('base64')}`;
    const res = createRes();
    await profileController.uploadBanner({ user: { id: 1 }, body: { image: dataUrl } }, res);

    assert.equal(res.statusCode, 200);
    assert.match(state.banner_url, /^\/uploads\/banners\/1-[0-9a-f]+\.png$/);
    assert.equal(res.body.profile.banner_url, state.banner_url);
  } finally {
    restoreDb();
  }
});

test('deleteBanner limpia el banner y borra la imagen de la base', async () => {
  const state = createProfileState({ banner_url: '/uploads/banners/1-abc.png', mediaDeletes: [] });
  const restoreDb = mockProfileQueries(state);

  try {
    const res = createRes();
    await profileController.deleteBanner({ user: { id: 1 } }, res);
    await new Promise((resolve) => setImmediate(resolve));

    assert.equal(res.statusCode, 200);
    assert.equal(state.banner_url, null);
    assert.equal(res.body.profile.banner_url, null);
    assert.deepEqual(state.mediaDeletes, ['/uploads/banners/1-abc.png']);
  } finally {
    restoreDb();
  }
});

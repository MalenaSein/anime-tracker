const test = require('node:test');
const assert = require('node:assert/strict');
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
        is_public: false,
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
    assert.equal(res.body.progress.level, 2);
    assert.equal(res.body.achievements[0].unlocked, true);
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

test('getPublicProfile oculta perfiles privados o inexistentes', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('FROM usuarios u')) {
      return [[{ id: 1, username: 'privado', is_public: false }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await profileController.getPublicProfile({ params: { username: 'privado' } }, res);
    assert.equal(res.statusCode, 404);
  } finally {
    restoreDb();
  }
});

test('refreshDerivedStats recalcula episodios y completados del usuario', async () => {
  let receivedParams;
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.includes('UPDATE user_stats us')) {
      receivedParams = params;
      return [{}];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    await xpService.refreshDerivedStats(7);
    assert.deepEqual(receivedParams, [7, 7, 7]);
  } finally {
    restoreDb();
  }
});

test('evaluateStatAchievements desbloquea logros por estadísticas y perfil', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('SELECT episodes_watched, longest_streak FROM user_stats')) {
      return [[{ episodes_watched: 120, longest_streak: 35 }]];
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

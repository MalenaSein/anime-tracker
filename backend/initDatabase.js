const db = require('./config/database');
const logger = require('./utils/logger');

// Campaña "de la casa" opcional. Se configura por variables de entorno y
// sirve para mostrar publicidad propia sin contratar una red externa.
// Ej.: ADS_HOUSE_LINK_URL=https://..., ADS_HOUSE_TITLE=..., ADS_HOUSE_IMAGE_URL=...
async function seedHouseAdCampaign() {
  const clickUrl = process.env.ADS_HOUSE_LINK_URL;
  if (!clickUrl || !/^https:\/\//i.test(clickUrl)) return;

  const title = (process.env.ADS_HOUSE_TITLE || 'Ryoiki Premium').slice(0, 120);
  const body = process.env.ADS_HOUSE_BODY ? process.env.ADS_HOUSE_BODY.slice(0, 255) : null;
  const imageUrl = process.env.ADS_HOUSE_IMAGE_URL || null;

  try {
    const [rows] = await db.query('SELECT id FROM ad_campaigns WHERE click_url = ? LIMIT 1', [clickUrl]);
    if (rows.length > 0) {
      await db.query(
        `UPDATE ad_campaigns
         SET slot = 'all', title = ?, body = ?, image_url = ?, click_url = ?, active = TRUE
         WHERE id = ?`,
        [title, body, imageUrl, clickUrl, rows[0].id]
      );
    } else {
      await db.query(
        `INSERT INTO ad_campaigns (slot, title, body, image_url, click_url, weight)
         VALUES ('all', ?, ?, ?, ?, 1)`,
        [title, body, imageUrl, clickUrl]
      );
    }
    logger.info('✅ Campaña de publicidad de la casa sincronizada');
  } catch (error) {
    logger.warn('⚠️ No se pudo sincronizar la campaña de publicidad:', error.message);
  }
}

async function initDatabase() {
  try {
    logger.info('🔧 Inicializando base de datos...');

    const [tables] = await db.query(`
      SELECT TABLE_NAME 
      FROM INFORMATION_SCHEMA.TABLES 
      WHERE TABLE_SCHEMA = DATABASE() 
        AND TABLE_NAME IN (
          'usuarios', 'animes', 'schedules', 'push_subscriptions',
          'anime_ratings', 'streaming_services', 'anime_streaming',
          'user_profiles', 'user_stats', 'xp_events', 'achievements', 'user_achievements',
          'plans', 'subscriptions', 'billing_events', 'email_events',
          'friendships', 'clubs', 'club_members', 'notifications',
          'club_posts', 'club_post_reactions', 'club_messages', 'club_invitations', 'notification_settings',
          'schedule_notifications', 'ad_campaigns', 'ad_impressions',
          'direct_messages', 'watch_parties', 'watch_party_messages',
          'anime_lists', 'anime_list_items', 'media'
        )
    `);

    const existingTables = tables.map(t => t.TABLE_NAME);
    const usuariosExists = existingTables.includes('usuarios');
    const animesExists = existingTables.includes('animes');
    const schedulesExists = existingTables.includes('schedules');
    const pushSubscriptionsExists = existingTables.includes('push_subscriptions');
    const animeRatingsExists = existingTables.includes('anime_ratings');
    const streamingServicesExists = existingTables.includes('streaming_services');
    const animeStreamingExists = existingTables.includes('anime_streaming');
    const friendshipsExists = existingTables.includes('friendships');
    const clubsExists = existingTables.includes('clubs');
    const clubMembersExists = existingTables.includes('club_members');
    const notificationsExists = existingTables.includes('notifications');
    const notificationSettingsExists = existingTables.includes('notification_settings');
    const clubPostsExists = existingTables.includes('club_posts');
    const clubPostReactionsExists = existingTables.includes('club_post_reactions');
    const clubMessagesExists = existingTables.includes('club_messages');
    const clubInvitationsExists = existingTables.includes('club_invitations');
    const scheduleNotificationsExists = existingTables.includes('schedule_notifications');
    const directMessagesExists = existingTables.includes('direct_messages');
    const watchPartiesExists = existingTables.includes('watch_parties');
    const watchPartyMessagesExists = existingTables.includes('watch_party_messages');
    const animeListsExists = existingTables.includes('anime_lists');
    const animeListItemsExists = existingTables.includes('anime_list_items');

    const tableExists = (name) => existingTables.includes(name);

    // ============================================
    // TABLA USUARIOS
    // ============================================
    if (!usuariosExists) {
      await db.query(`
        CREATE TABLE usuarios (
          id INT AUTO_INCREMENT PRIMARY KEY,
          username VARCHAR(50) NOT NULL UNIQUE,
          email VARCHAR(100) NOT NULL UNIQUE,
          password VARCHAR(255) NOT NULL,
          firebase_uid VARCHAR(255) NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY unique_firebase_uid (firebase_uid),
          INDEX idx_email (email),
          INDEX idx_username (username)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      logger.info('✅ Tabla "usuarios" creada');
    } else {
      const [cols] = await db.query(`
        SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usuarios'
        AND COLUMN_NAME IN ('recovery_pin', 'reset_token', 'reset_token_expiry', 'firebase_uid')
      `);
      const colNames = cols.map(c => c.COLUMN_NAME);

      // Columnas legacy de recuperación de contraseña: ya no se usan
      // (el reset va por Firebase). Se eliminan para evitar código muerto.
      for (const legacyColumn of ['recovery_pin', 'reset_token', 'reset_token_expiry']) {
        if (colNames.includes(legacyColumn)) {
          await db.query(`ALTER TABLE usuarios DROP COLUMN ${legacyColumn}`)
            .catch((error) => {
              logger.warn(`⚠️ No se pudo eliminar la columna legacy ${legacyColumn}:`, error.message);
            });
          logger.info(`✅ Columna legacy ${legacyColumn} eliminada de usuarios`);
        }
      }

      if (!colNames.includes('firebase_uid')) {
        await db.query(`ALTER TABLE usuarios ADD COLUMN firebase_uid VARCHAR(255) NULL`);
        logger.info('✅ Columna firebase_uid agregada a usuarios');
      }

      // Asegurar índice UNIQUE (puede fallar si hubiera duplicados históricos)
      const [uidIndexes] = await db.query(`
        SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usuarios'
        AND COLUMN_NAME = 'firebase_uid' AND NON_UNIQUE = 0
      `);
      if (uidIndexes.length === 0) {
        await db.query(`ALTER TABLE usuarios ADD UNIQUE INDEX unique_firebase_uid (firebase_uid)`)
          .catch((error) => {
            logger.warn('⚠️ No se pudo crear el índice UNIQUE de firebase_uid:', error.message);
          });
        logger.info('✅ Índice UNIQUE de firebase_uid verificado');
      }

      logger.info('✅ Tabla "usuarios" verificada');
    }

    // ============================================
    // TABLA ANIMES
    // ============================================
    if (!animesExists) {
      await db.query(`
        CREATE TABLE animes (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id INT NOT NULL,
          nombre VARCHAR(255) NOT NULL,
          imagen_url VARCHAR(500),
          tipo VARCHAR(50) DEFAULT 'Desconocido',
          capitulos_vistos INT DEFAULT 0,
          estado ENUM('viendo', 'completado', 'abandonado', 'por_ver') DEFAULT 'viendo',
          calificacion INT,
          generos VARCHAR(255),
          season VARCHAR(6),
          season_year INT,
          metadata_attempts INT NOT NULL DEFAULT 0,
          metadata_retry_at DATETIME NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES usuarios(id) ON DELETE CASCADE,
          INDEX idx_user_id (user_id),
          INDEX idx_estado (estado)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      logger.info('✅ Tabla "animes" creada');
    } else {
      const [enumInfo] = await db.query(`
        SELECT COLUMN_TYPE FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'animes' AND COLUMN_NAME = 'estado'
      `);
      if (enumInfo.length > 0 && (enumInfo[0].COLUMN_TYPE.includes('pausado') || !enumInfo[0].COLUMN_TYPE.includes('por_ver'))) {
        if (enumInfo[0].COLUMN_TYPE.includes('pausado')) {
          await db.query(`UPDATE animes SET estado = 'abandonado' WHERE estado = 'pausado'`);
          logger.info('✅ Animes "pausado" migrados a "abandonado"');
        }
        await db.query(`
          ALTER TABLE animes MODIFY COLUMN estado 
          ENUM('viendo', 'completado', 'abandonado', 'por_ver') DEFAULT 'viendo'
        `);
        logger.info('✅ ENUM de estados de animes actualizado');
      }

      const [columns] = await db.query(`
        SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'animes' AND COLUMN_NAME = 'generos'
      `);
      if (columns.length === 0) {
        await db.query(`ALTER TABLE animes ADD COLUMN generos VARCHAR(255)`);
        logger.info('✅ Columna "generos" agregada a animes');
      }

      const [notaCol] = await db.query(`
        SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'animes' AND COLUMN_NAME = 'nota'
      `);
      if (notaCol.length === 0) {
        await db.query(`ALTER TABLE animes ADD COLUMN nota TEXT`);
        logger.info('✅ Columna "nota" agregada a animes');
      }

      const [seasonCol] = await db.query(`
        SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'animes' AND COLUMN_NAME = 'season'
      `);
      if (seasonCol.length === 0) {
        await db.query(`ALTER TABLE animes ADD COLUMN season VARCHAR(6)`);
        logger.info('✅ Columna "season" agregada a animes');
      }

      const [seasonYearCol] = await db.query(`
        SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'animes' AND COLUMN_NAME = 'season_year'
      `);
      if (seasonYearCol.length === 0) {
        await db.query(`ALTER TABLE animes ADD COLUMN season_year INT`);
        logger.info('✅ Columna "season_year" agregada a animes');
      }

      const [metadataAttemptsCol] = await db.query(`
        SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'animes' AND COLUMN_NAME = 'metadata_attempts'
      `);
      if (metadataAttemptsCol.length === 0) {
        await db.query(`ALTER TABLE animes ADD COLUMN metadata_attempts INT NOT NULL DEFAULT 0`);
        logger.info('✅ Columna "metadata_attempts" agregada a animes');
      }

      const [metadataRetryCol] = await db.query(`
        SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'animes' AND COLUMN_NAME = 'metadata_retry_at'
      `);
      if (metadataRetryCol.length === 0) {
        await db.query(`ALTER TABLE animes ADD COLUMN metadata_retry_at DATETIME NULL`);
        logger.info('✅ Columna "metadata_retry_at" agregada a animes');
      }

      logger.info('✅ Tabla "animes" verificada');
    }

    // ============================================
    // TABLA SCHEDULES
    // ============================================
    if (!schedulesExists) {
      await db.query(`
        CREATE TABLE schedules (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id INT NOT NULL,
          anime_id INT NOT NULL,
          day INT NOT NULL CHECK (day >= 0 AND day <= 6),
          hour INT NOT NULL CHECK (hour >= 0 AND hour <= 23),
          minute INT NOT NULL DEFAULT 0 CHECK (minute IN (0, 15, 30, 45)),
          notification_enabled BOOLEAN DEFAULT TRUE,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES usuarios(id) ON DELETE CASCADE,
          FOREIGN KEY (anime_id) REFERENCES animes(id) ON DELETE CASCADE,
          UNIQUE KEY unique_schedule (user_id, anime_id, day, hour, minute),
          INDEX idx_user_id (user_id),
          INDEX idx_day_hour_minute (day, hour, minute),
          INDEX idx_notification (notification_enabled)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      logger.info('✅ Tabla "schedules" creada');
    } else {
      const [minuteColumn] = await db.query(`
        SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'schedules' AND COLUMN_NAME = 'minute'
      `);
      if (minuteColumn.length === 0) {
        await db.query(`ALTER TABLE schedules ADD COLUMN minute INT NOT NULL DEFAULT 0 AFTER hour`);
        await db.query(`ALTER TABLE schedules DROP INDEX unique_schedule`).catch(() => {});
        await db.query(`ALTER TABLE schedules ADD UNIQUE KEY unique_schedule (user_id, anime_id, day, hour, minute)`);
        logger.info('✅ Columna "minute" agregada a schedules');
      }
      logger.info('✅ Tabla "schedules" verificada');
    }

    // ============================================
    // TABLA SCHEDULE_NOTIFICATIONS (idempotencia del scheduler)
    // ============================================
    if (!scheduleNotificationsExists) {
      await db.query(`
        CREATE TABLE schedule_notifications (
          id INT AUTO_INCREMENT PRIMARY KEY,
          schedule_id INT NOT NULL,
          scheduled_for DATETIME NOT NULL,
          sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY uq_schedule_notification (schedule_id, scheduled_for),
          FOREIGN KEY (schedule_id) REFERENCES schedules(id) ON DELETE CASCADE,
          INDEX idx_schedule_notifications_sent (sent_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      logger.info('✅ Tabla "schedule_notifications" creada');
    } else {
      logger.info('✅ Tabla "schedule_notifications" verificada');
    }

    // ============================================
    // TABLA PUSH_SUBSCRIPTIONS
    // ============================================
    if (!pushSubscriptionsExists) {
      await db.query(`
        CREATE TABLE push_subscriptions (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id INT NOT NULL,
          endpoint VARCHAR(500) NOT NULL,
          p256dh VARCHAR(255) NOT NULL,
          auth VARCHAR(255) NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES usuarios(id) ON DELETE CASCADE,
          UNIQUE KEY uq_push_user_endpoint (user_id, endpoint(255)),
          INDEX idx_user_id (user_id),
          INDEX idx_endpoint (endpoint(255))
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      logger.info('✅ Tabla "push_subscriptions" creada');
    } else {
      // Migración: el endpoint era UNIQUE global, lo que permitía que un usuario
      // "reclamara" la suscripción de otro. La unicidad pasa a ser por usuario.
      const [endpointIndexes] = await db.query(`
        SELECT INDEX_NAME, NON_UNIQUE, SEQ_IN_INDEX, COLUMN_NAME
        FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'push_subscriptions'
          AND NON_UNIQUE = 0
        ORDER BY INDEX_NAME, SEQ_IN_INDEX
      `);
      const uniqueIndexes = endpointIndexes.reduce((acc, row) => {
        acc[row.INDEX_NAME] = acc[row.INDEX_NAME] || [];
        acc[row.INDEX_NAME].push(row.COLUMN_NAME);
        return acc;
      }, {});
      const hasScopedUnique = Object.values(uniqueIndexes)
        .some((cols) => cols.length === 2 && cols.includes('user_id') && cols.includes('endpoint'));

      if (!hasScopedUnique) {
        const legacyEndpointIndex = Object.entries(uniqueIndexes)
          .find(([, cols]) => cols.length === 1 && cols[0] === 'endpoint');
        if (legacyEndpointIndex) {
          await db.query(`ALTER TABLE push_subscriptions DROP INDEX \`${legacyEndpointIndex[0]}\``)
            .catch((error) => logger.warn('⚠️ No se pudo quitar el índice UNIQUE de endpoint:', error.message));
        }
        await db.query(
          `ALTER TABLE push_subscriptions ADD UNIQUE KEY uq_push_user_endpoint (user_id, endpoint(255))`
        )
          .then(() => logger.info('✅ Índice UNIQUE de push por usuario verificado'))
          .catch((error) => {
            logger.warn('⚠️ No se pudo crear el índice UNIQUE de push por usuario:', error.message);
          });
      }
      logger.info('✅ Tabla "push_subscriptions" verificada');
    }

    // ============================================
    // TABLA STREAMING_SERVICES
    // ============================================
    if (!streamingServicesExists) {
      await db.query(`
        CREATE TABLE streaming_services (
          id INT AUTO_INCREMENT PRIMARY KEY,
          slug VARCHAR(50) NOT NULL UNIQUE,
          nombre VARCHAR(100) NOT NULL,
          url_home VARCHAR(500) NULL,
          activo BOOLEAN NOT NULL DEFAULT TRUE,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      logger.info('✅ Tabla "streaming_services" creada');
    } else {
      logger.info('✅ Tabla "streaming_services" verificada');
    }

    await db.query(`
      INSERT IGNORE INTO streaming_services (slug, nombre, url_home) VALUES
        ('crunchyroll', 'Crunchyroll', 'https://www.crunchyroll.com'),
        ('netflix', 'Netflix', 'https://www.netflix.com'),
        ('prime-video', 'Prime Video', 'https://www.primevideo.com'),
        ('disney-plus', 'Disney+', 'https://www.disneyplus.com'),
        ('max', 'Max', 'https://www.max.com'),
        ('apple-tv', 'Apple TV+', 'https://tv.apple.com'),
        ('otro', 'Otro', NULL)
    `);

    // ============================================
    // TABLA ANIME_RATINGS
    // ============================================
    if (!animeRatingsExists) {
      await db.query(`
        CREATE TABLE anime_ratings (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id INT NOT NULL,
          anime_id INT NOT NULL,
          temporada INT NOT NULL,
          episodio INT NOT NULL DEFAULT 0,
          calificacion TINYINT NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES usuarios(id) ON DELETE CASCADE,
          FOREIGN KEY (anime_id) REFERENCES animes(id) ON DELETE CASCADE,
          UNIQUE KEY uq_anime_rating (user_id, anime_id, temporada, episodio),
          INDEX idx_anime_ratings_anime (anime_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      logger.info('✅ Tabla "anime_ratings" creada');
    } else {
      logger.info('✅ Tabla "anime_ratings" verificada');
    }

    // ============================================
    // TABLA ANIME_STREAMING (una fuente preferida por anime)
    // ============================================
    if (!animeStreamingExists) {
      await db.query(`
        CREATE TABLE anime_streaming (
          anime_id INT PRIMARY KEY,
          service_id INT NOT NULL,
          url VARCHAR(500) NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          FOREIGN KEY (anime_id) REFERENCES animes(id) ON DELETE CASCADE,
          FOREIGN KEY (service_id) REFERENCES streaming_services(id) ON DELETE RESTRICT,
          INDEX idx_anime_streaming_service (service_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      logger.info('✅ Tabla "anime_streaming" creada');
    } else {
      logger.info('✅ Tabla "anime_streaming" verificada');
    }

    // ============================================
    // TABLAS DE PERFILES, XP Y LOGROS
    // ============================================
    if (!tableExists('user_profiles')) {
      await db.query(`
        CREATE TABLE user_profiles (
          user_id INT PRIMARY KEY,
          bio VARCHAR(160) NULL,
          avatar_url VARCHAR(500) NULL,
          banner_url VARCHAR(500) NULL,
          accent_color CHAR(7) NOT NULL DEFAULT '#8e3a4b',
          favorite_anime_id INT NULL,
          is_public BOOLEAN NOT NULL DEFAULT FALSE,
          ads_consent BOOLEAN NOT NULL DEFAULT FALSE,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES usuarios(id) ON DELETE CASCADE,
          FOREIGN KEY (favorite_anime_id) REFERENCES animes(id) ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      logger.info('✅ Tabla "user_profiles" creada');
    } else {
      const [profileColumns] = await db.query(`
        SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'user_profiles'
          AND COLUMN_NAME IN ('ads_consent', 'banner_url', 'language')
      `);
      const profileColumnNames = profileColumns.map(c => c.COLUMN_NAME);
      if (!profileColumnNames.includes('ads_consent')) {
        await db.query(`ALTER TABLE user_profiles ADD COLUMN ads_consent BOOLEAN NOT NULL DEFAULT FALSE`);
        logger.info('✅ Columna ads_consent agregada a user_profiles');
      }
      if (!profileColumnNames.includes('banner_url')) {
        await db.query(`ALTER TABLE user_profiles ADD COLUMN banner_url VARCHAR(500) NULL`);
        logger.info('✅ Columna banner_url agregada a user_profiles');
      }
      if (!profileColumnNames.includes('language')) {
        await db.query(`ALTER TABLE user_profiles ADD COLUMN language VARCHAR(5) NOT NULL DEFAULT 'es'`);
        logger.info('✅ Columna language agregada a user_profiles');
      }
      logger.info('✅ Tabla "user_profiles" verificada');
    }

    if (!tableExists('user_stats')) {
      await db.query(`
        CREATE TABLE user_stats (
          user_id INT PRIMARY KEY,
          total_xp INT NOT NULL DEFAULT 0,
          episodes_watched INT NOT NULL DEFAULT 0,
          animes_completed INT NOT NULL DEFAULT 0,
          current_streak INT NOT NULL DEFAULT 0,
          longest_streak INT NOT NULL DEFAULT 0,
          last_activity_date DATE NULL,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES usuarios(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      logger.info('✅ Tabla "user_stats" creada');
    } else {
      const [statColumns] = await db.query(`
        SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'user_stats'
          AND COLUMN_NAME IN ('episodes_watched', 'animes_completed', 'current_streak', 'longest_streak', 'last_activity_date')
      `);
      const statColumnNames = statColumns.map(c => c.COLUMN_NAME);
      const statMigrations = [
        ['episodes_watched', 'INT NOT NULL DEFAULT 0'],
        ['animes_completed', 'INT NOT NULL DEFAULT 0'],
        ['current_streak', 'INT NOT NULL DEFAULT 0'],
        ['longest_streak', 'INT NOT NULL DEFAULT 0'],
        ['last_activity_date', 'DATE NULL']
      ];
      for (const [column, definition] of statMigrations) {
        if (!statColumnNames.includes(column)) {
          await db.query(`ALTER TABLE user_stats ADD COLUMN ${column} ${definition}`);
          logger.info(`✅ Columna ${column} agregada a user_stats`);
        }
      }
      logger.info('✅ Tabla "user_stats" verificada');
    }

    if (!tableExists('xp_events')) {
      await db.query(`
        CREATE TABLE xp_events (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id INT NOT NULL,
          type VARCHAR(40) NOT NULL,
          ref_id VARCHAR(120) NOT NULL,
          amount INT NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES usuarios(id) ON DELETE CASCADE,
          UNIQUE KEY uq_xp_event (user_id, type, ref_id),
          INDEX idx_xp_events_user_date (user_id, created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      logger.info('✅ Tabla "xp_events" creada');
    } else {
      logger.info('✅ Tabla "xp_events" verificada');
    }

    if (!tableExists('achievements')) {
      await db.query(`
        CREATE TABLE achievements (
          id INT AUTO_INCREMENT PRIMARY KEY,
          code VARCHAR(50) NOT NULL UNIQUE,
          nombre VARCHAR(100) NOT NULL,
          descripcion VARCHAR(255) NOT NULL,
          xp_reward INT NOT NULL DEFAULT 0,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      logger.info('✅ Tabla "achievements" creada');
    } else {
      logger.info('✅ Tabla "achievements" verificada');
    }

    await db.query(`
      INSERT IGNORE INTO achievements (code, nombre, descripcion, xp_reward) VALUES
        ('first_completed', 'Primer final', 'Completaste tu primer anime', 50),
        ('five_completed', 'Maratón', 'Completaste 5 animes', 150),
        ('ten_completed', 'Coleccionista', 'Completaste 10 animes', 300),
        ('first_rating', 'Crítico', 'Calificaste un anime', 20),
        ('ratings_25', 'Juez', 'Calificaste 25 animes', 200),
        ('first_episode_rating', 'Detallista', 'Calificaste una temporada o episodio', 30),
        ('first_streaming', 'Encontró su fuente', 'Guardaste dónde ves un anime', 20),
        ('episodes_100', 'Cien episodios', 'Viste 100 episodios', 200),
        ('profile_complete', 'Perfil completo', 'Completaste tu perfil con avatar, bio y favorito', 100),
        ('streak_30', 'Constancia', 'Mantuviste una racha de 30 días', 500),
        ('season_current_first', 'Estreno de temporada', 'Agregaste tu primer anime de la temporada actual', 30),
        ('season_current_three', 'Siguiendo la temporada', 'Tres animes de la temporada actual en tu lista', 100),
        ('season_current_five', 'Fan de la temporada', 'Cinco animes de la temporada actual en tu lista', 200),
        ('season_current_completed', 'Temporada cerrada', 'Completaste un anime de la temporada actual', 150)
    `);

    if (!tableExists('user_achievements')) {
      await db.query(`
        CREATE TABLE user_achievements (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id INT NOT NULL,
          achievement_id INT NOT NULL,
          unlocked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES usuarios(id) ON DELETE CASCADE,
          FOREIGN KEY (achievement_id) REFERENCES achievements(id) ON DELETE CASCADE,
          UNIQUE KEY uq_user_achievement (user_id, achievement_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      logger.info('✅ Tabla "user_achievements" creada');
    } else {
      logger.info('✅ Tabla "user_achievements" verificada');
    }

    // ============================================
    // TABLAS DE PLANES / SUSCRIPCIONES / FACTURACIÓN
    // ============================================
    if (!tableExists('plans')) {
      await db.query(`
        CREATE TABLE plans (
          id INT AUTO_INCREMENT PRIMARY KEY,
          code VARCHAR(30) NOT NULL UNIQUE,
          nombre VARCHAR(100) NOT NULL,
          descripcion VARCHAR(255) NULL,
          precio_centavos INT NOT NULL DEFAULT 0,
          moneda VARCHAR(10) NOT NULL DEFAULT 'ARS',
          periodo VARCHAR(20) NOT NULL DEFAULT 'monthly',
          activo BOOLEAN NOT NULL DEFAULT TRUE,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      logger.info('✅ Tabla "plans" creada');
    } else {
      logger.info('✅ Tabla "plans" verificada');
    }

    const premiumPriceCentavos = Number.parseInt(process.env.PREMIUM_PRICE_CENTAVOS || '0', 10);
    const premiumCurrency = (process.env.PREMIUM_CURRENCY || 'ARS').trim().toUpperCase().slice(0, 10);
    const safePremiumPrice = Number.isInteger(premiumPriceCentavos) && premiumPriceCentavos >= 0
      ? premiumPriceCentavos
      : 0;

    await db.query(`
      INSERT INTO plans (code, nombre, descripcion, precio_centavos, moneda, periodo) VALUES
        ('free', 'Gratis', 'Funciones básicas y exportación de tu lista', 0, 'ARS', 'monthly'),
        ('premium', 'Premium', 'Sin anuncios y funciones extras', ?, ?, 'monthly')
      ON DUPLICATE KEY UPDATE
        nombre = VALUES(nombre),
        descripcion = VALUES(descripcion),
        precio_centavos = VALUES(precio_centavos),
        moneda = VALUES(moneda)
    `, [safePremiumPrice, premiumCurrency]);

    if (!tableExists('subscriptions')) {
      await db.query(`
        CREATE TABLE subscriptions (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id INT NOT NULL,
          plan_id INT NOT NULL,
          status ENUM('active', 'trialing', 'past_due', 'canceled') NOT NULL DEFAULT 'active',
          provider VARCHAR(30) NULL,
          provider_subscription_id VARCHAR(255) NULL,
          provider_customer_id VARCHAR(255) NULL,
          current_period_end DATETIME NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES usuarios(id) ON DELETE CASCADE,
          FOREIGN KEY (plan_id) REFERENCES plans(id) ON DELETE RESTRICT,
          UNIQUE KEY uq_subscription_provider (provider, provider_subscription_id),
          INDEX idx_subscriptions_user_status (user_id, status)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      logger.info('✅ Tabla "subscriptions" creada');
    } else {
      const [subColumns] = await db.query(`
        SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'subscriptions'
          AND COLUMN_NAME IN ('provider_customer_id')
      `);
      if (!subColumns.some(col => col.COLUMN_NAME === 'provider_customer_id')) {
        await db.query(`ALTER TABLE subscriptions ADD COLUMN provider_customer_id VARCHAR(255) NULL AFTER provider_subscription_id`);
        logger.info('✅ Columna provider_customer_id agregada a subscriptions');
      }

      // UNIQUE (provider, provider_subscription_id): evita suscripciones duplicadas
      // cuando dos webhooks concurrentes insertan el mismo recurso.
      const [subIndexes] = await db.query(`
        SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'subscriptions'
          AND INDEX_NAME = 'uq_subscription_provider'
      `);
      if (subIndexes.length === 0) {
        await db.query(
          `ALTER TABLE subscriptions ADD UNIQUE KEY uq_subscription_provider (provider, provider_subscription_id)`
        )
          .then(() => logger.info('✅ Índice UNIQUE de suscripciones verificado'))
          .catch((error) => {
            logger.warn('⚠️ No se pudo crear el índice UNIQUE de suscripciones:', error.message);
          });
      }
      logger.info('✅ Tabla "subscriptions" verificada');
    }

    if (!tableExists('billing_events')) {
      await db.query(`
        CREATE TABLE billing_events (
          id INT AUTO_INCREMENT PRIMARY KEY,
          provider VARCHAR(30) NOT NULL,
          event_id VARCHAR(255) NOT NULL,
          type VARCHAR(100) NOT NULL,
          payload LONGTEXT NULL,
          processed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY uq_billing_event (provider, event_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      logger.info('✅ Tabla "billing_events" creada');
    } else {
      logger.info('✅ Tabla "billing_events" verificada');
    }

    // ============================================
    // TABLA EMAIL_EVENTS (idempotencia y auditoría de correos)
    // ============================================
    // Registra cada correo transaccional enviado. El UNIQUE de dedupe_key evita
    // reenviar el mismo correo (reintentos de webhook, recordatorios, syncs).
    if (!tableExists('email_events')) {
      await db.query(`
        CREATE TABLE email_events (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id INT NULL,
          type VARCHAR(40) NOT NULL,
          provider VARCHAR(30) NULL,
          provider_subscription_id VARCHAR(255) NULL,
          dedupe_key VARCHAR(255) NOT NULL,
          sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY uq_email_event (dedupe_key),
          INDEX idx_email_events_user (user_id, sent_at),
          FOREIGN KEY (user_id) REFERENCES usuarios(id) ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      logger.info('✅ Tabla "email_events" creada');
    } else {
      logger.info('✅ Tabla "email_events" verificada');
    }

    // ============================================
    // TABLAS DE PUBLICIDAD
    // ============================================
    if (!tableExists('ad_campaigns')) {
      await db.query(`
        CREATE TABLE ad_campaigns (
          id INT AUTO_INCREMENT PRIMARY KEY,
          slot VARCHAR(40) NOT NULL DEFAULT 'all',
          title VARCHAR(120) NOT NULL,
          body VARCHAR(255) NULL,
          image_url VARCHAR(500) NULL,
          click_url VARCHAR(500) NOT NULL,
          weight INT NOT NULL DEFAULT 1,
          active BOOLEAN NOT NULL DEFAULT TRUE,
          starts_at TIMESTAMP NULL,
          ends_at TIMESTAMP NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_ad_campaigns_slot (slot, active)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      logger.info('✅ Tabla "ad_campaigns" creada');
    } else {
      logger.info('✅ Tabla "ad_campaigns" verificada');
    }

    if (!tableExists('ad_impressions')) {
      await db.query(`
        CREATE TABLE ad_impressions (
          id INT AUTO_INCREMENT PRIMARY KEY,
          campaign_id INT NOT NULL,
          user_id INT NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (campaign_id) REFERENCES ad_campaigns(id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES usuarios(id) ON DELETE CASCADE,
          INDEX idx_ad_impressions_user (user_id, created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      logger.info('✅ Tabla "ad_impressions" creada');
    } else {
      logger.info('✅ Tabla "ad_impressions" verificada');
    }

    await seedHouseAdCampaign();

    // ============================================
    // TABLAS SOCIALES: AMIGOS Y CLUBES
    // ============================================
    if (!friendshipsExists) {
      await db.query(`
        CREATE TABLE friendships (
          id INT AUTO_INCREMENT PRIMARY KEY,
          requester_id INT NOT NULL,
          addressee_id INT NOT NULL,
          status ENUM('pending', 'accepted') NOT NULL DEFAULT 'pending',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          FOREIGN KEY (requester_id) REFERENCES usuarios(id) ON DELETE CASCADE,
          FOREIGN KEY (addressee_id) REFERENCES usuarios(id) ON DELETE CASCADE,
          UNIQUE KEY unique_friendship (requester_id, addressee_id),
          INDEX idx_friendships_addressee (addressee_id, status),
          INDEX idx_friendships_requester (requester_id, status)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      logger.info('✅ Tabla "friendships" creada');
    } else {
      logger.info('✅ Tabla "friendships" verificada');
    }

    if (!clubsExists) {
      await db.query(`
        CREATE TABLE clubs (
          id INT AUTO_INCREMENT PRIMARY KEY,
          name VARCHAR(80) NOT NULL UNIQUE,
          description VARCHAR(300) NULL,
          owner_id INT NOT NULL,
          is_private BOOLEAN NOT NULL DEFAULT FALSE,
          avatar_url VARCHAR(500) NULL,
          cover_url VARCHAR(500) NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          FOREIGN KEY (owner_id) REFERENCES usuarios(id) ON DELETE CASCADE,
          INDEX idx_clubs_owner (owner_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      logger.info('✅ Tabla "clubs" creada');
    } else {
      const [clubCols] = await db.query(`
        SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'clubs'
      `);
      const clubColumnNames = clubCols.map((column) => column.COLUMN_NAME);
      const clubMigrations = [
        { name: 'is_private', definition: 'BOOLEAN NOT NULL DEFAULT FALSE AFTER owner_id' },
        { name: 'avatar_url', definition: 'VARCHAR(500) NULL' },
        { name: 'cover_url', definition: 'VARCHAR(500) NULL' }
      ];
      for (const migration of clubMigrations) {
        if (!clubColumnNames.includes(migration.name)) {
          await db.query(
            `ALTER TABLE clubs ADD COLUMN ${migration.name} ${migration.definition}`
          ).catch((error) => logger.warn(`⚠️ No se pudo agregar ${migration.name} a clubs:`, error.message));
          logger.info(`✅ Columna ${migration.name} agregada a clubs`);
        }
      }
      logger.info('✅ Tabla "clubs" verificada');
    }

    if (!clubMembersExists) {
      await db.query(`
        CREATE TABLE club_members (
          id INT AUTO_INCREMENT PRIMARY KEY,
          club_id INT NOT NULL,
          user_id INT NOT NULL,
          role ENUM('owner', 'member') NOT NULL DEFAULT 'member',
          joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (club_id) REFERENCES clubs(id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES usuarios(id) ON DELETE CASCADE,
          UNIQUE KEY unique_club_member (club_id, user_id),
          INDEX idx_club_members_user (user_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      logger.info('✅ Tabla "club_members" creada');
    } else {
      logger.info('✅ Tabla "club_members" verificada');
    }

    if (!clubPostsExists) {
      await db.query(`
        CREATE TABLE club_posts (
          id INT AUTO_INCREMENT PRIMARY KEY,
          club_id INT NOT NULL,
          user_id INT NOT NULL,
          content VARCHAR(1000) NOT NULL,
          image_url VARCHAR(500) NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          FOREIGN KEY (club_id) REFERENCES clubs(id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES usuarios(id) ON DELETE CASCADE,
          INDEX idx_club_posts_club_created (club_id, created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      logger.info('✅ Tabla "club_posts" creada');
    } else {
      const [clubPostCols] = await db.query(`
        SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'club_posts'
      `);
      if (!clubPostCols.map((column) => column.COLUMN_NAME).includes('image_url')) {
        await db.query('ALTER TABLE club_posts ADD COLUMN image_url VARCHAR(500) NULL')
          .catch((error) => logger.warn('⚠️ No se pudo agregar image_url a club_posts:', error.message));
        logger.info('✅ Columna image_url agregada a club_posts');
      }
      logger.info('✅ Tabla "club_posts" verificada');
    }

    if (!clubPostReactionsExists) {
      await db.query(`
        CREATE TABLE club_post_reactions (
          id INT AUTO_INCREMENT PRIMARY KEY,
          post_id INT NOT NULL,
          user_id INT NOT NULL,
          reaction_type VARCHAR(20) NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          FOREIGN KEY (post_id) REFERENCES club_posts(id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES usuarios(id) ON DELETE CASCADE,
          UNIQUE KEY unique_club_post_user_reaction (post_id, user_id),
          INDEX idx_club_post_reactions_post_type (post_id, reaction_type)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      logger.info('✅ Tabla "club_post_reactions" creada');
    } else {
      logger.info('✅ Tabla "club_post_reactions" verificada');
    }

    if (!clubMessagesExists) {
      await db.query(`
        CREATE TABLE club_messages (
          id INT AUTO_INCREMENT PRIMARY KEY,
          club_id INT NOT NULL,
          user_id INT NOT NULL,
          content VARCHAR(500) NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (club_id) REFERENCES clubs(id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES usuarios(id) ON DELETE CASCADE,
          INDEX idx_club_messages_club_id (club_id, id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      logger.info('✅ Tabla "club_messages" creada');
    } else {
      logger.info('✅ Tabla "club_messages" verificada');
    }

    if (!clubInvitationsExists) {
      await db.query(`
        CREATE TABLE club_invitations (
          id INT AUTO_INCREMENT PRIMARY KEY,
          club_id INT NOT NULL,
          inviter_id INT NOT NULL,
          invitee_id INT NOT NULL,
          status ENUM('pending', 'accepted', 'declined') NOT NULL DEFAULT 'pending',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          FOREIGN KEY (club_id) REFERENCES clubs(id) ON DELETE CASCADE,
          FOREIGN KEY (inviter_id) REFERENCES usuarios(id) ON DELETE CASCADE,
          FOREIGN KEY (invitee_id) REFERENCES usuarios(id) ON DELETE CASCADE,
          UNIQUE KEY unique_club_invitee (club_id, invitee_id),
          INDEX idx_club_invitations_invitee (invitee_id, status)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      logger.info('✅ Tabla "club_invitations" creada');
    } else {
      logger.info('✅ Tabla "club_invitations" verificada');
    }

    if (!notificationsExists) {
      await db.query(`
        CREATE TABLE notifications (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id INT NOT NULL,
          actor_id INT NULL,
          type VARCHAR(50) NOT NULL,
          title VARCHAR(150) NOT NULL,
          body VARCHAR(500) NOT NULL,
          link VARCHAR(255) NULL,
          read_at DATETIME NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES usuarios(id) ON DELETE CASCADE,
          FOREIGN KEY (actor_id) REFERENCES usuarios(id) ON DELETE SET NULL,
          INDEX idx_notifications_user_created (user_id, created_at),
          INDEX idx_notifications_user_read (user_id, read_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      logger.info('✅ Tabla "notifications" creada');
    } else {
      logger.info('✅ Tabla "notifications" verificada');
    }

    // Migración: columnas para enriquecer la notificación (imagen de anime,
    // club y agrupado de mensajes privados).
    const [notifExtraCols] = await db.query(`
      SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'notifications'
      AND COLUMN_NAME IN ('anime_id', 'club_id', 'count')
    `);
    const notifExtraNames = notifExtraCols.map((c) => c.COLUMN_NAME);
    if (!notifExtraNames.includes('anime_id')) {
      await db.query(`ALTER TABLE notifications ADD COLUMN anime_id INT NULL AFTER actor_id`)
        .catch((error) => logger.warn('⚠️ No se pudo agregar notifications.anime_id:', error.message));
    }
    if (!notifExtraNames.includes('club_id')) {
      await db.query(`ALTER TABLE notifications ADD COLUMN club_id INT NULL AFTER anime_id`)
        .catch((error) => logger.warn('⚠️ No se pudo agregar notifications.club_id:', error.message));
    }
    if (!notifExtraNames.includes('count')) {
      await db.query(`ALTER TABLE notifications ADD COLUMN count INT NOT NULL DEFAULT 1 AFTER body`)
        .catch((error) => logger.warn('⚠️ No se pudo agregar notifications.count:', error.message));
    }
    const [notifGroupIndex] = await db.query(`
      SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'notifications'
      AND INDEX_NAME = 'idx_notifications_group'
    `);
    if (notifGroupIndex.length === 0) {
      await db.query(
        `ALTER TABLE notifications ADD INDEX idx_notifications_group (user_id, actor_id, type, read_at)`
      ).catch((error) => logger.warn('⚠️ No se pudo crear idx_notifications_group:', error.message));
    }

    if (!notificationSettingsExists) {
      await db.query(`
        CREATE TABLE notification_settings (
          user_id INT PRIMARY KEY,
          calendar_enabled BOOLEAN NOT NULL DEFAULT TRUE,
          friend_requests_enabled BOOLEAN NOT NULL DEFAULT TRUE,
          club_posts_enabled BOOLEAN NOT NULL DEFAULT TRUE,
          club_chat_enabled BOOLEAN NOT NULL DEFAULT TRUE,
          club_invites_enabled BOOLEAN NOT NULL DEFAULT TRUE,
          direct_messages_enabled BOOLEAN NOT NULL DEFAULT TRUE,
          watch_parties_enabled BOOLEAN NOT NULL DEFAULT TRUE,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES usuarios(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      logger.info('✅ Tabla "notification_settings" creada');
    } else {
      const [notifCols] = await db.query(`
        SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'notification_settings'
        AND COLUMN_NAME IN ('direct_messages_enabled', 'watch_parties_enabled', 'club_invites_enabled')
      `);
      const notifColNames = notifCols.map((c) => c.COLUMN_NAME);
      if (!notifColNames.includes('club_invites_enabled')) {
        await db.query(
          `ALTER TABLE notification_settings ADD COLUMN club_invites_enabled BOOLEAN NOT NULL DEFAULT TRUE AFTER club_chat_enabled`
        ).catch((error) => logger.warn('⚠️ No se pudo agregar club_invites_enabled:', error.message));
      }
      if (!notifColNames.includes('direct_messages_enabled')) {
        await db.query(
          `ALTER TABLE notification_settings ADD COLUMN direct_messages_enabled BOOLEAN NOT NULL DEFAULT TRUE AFTER club_chat_enabled`
        ).catch((error) => logger.warn('⚠️ No se pudo agregar direct_messages_enabled:', error.message));
      }
      if (!notifColNames.includes('watch_parties_enabled')) {
        await db.query(
          `ALTER TABLE notification_settings ADD COLUMN watch_parties_enabled BOOLEAN NOT NULL DEFAULT TRUE AFTER direct_messages_enabled`
        ).catch((error) => logger.warn('⚠️ No se pudo agregar watch_parties_enabled:', error.message));
      }
      logger.info('✅ Tabla "notification_settings" verificada');
    }

    if (!directMessagesExists) {
      await db.query(`
        CREATE TABLE direct_messages (
          id INT AUTO_INCREMENT PRIMARY KEY,
          sender_id INT NOT NULL,
          recipient_id INT NOT NULL,
          content VARCHAR(1000) NOT NULL,
          read_at DATETIME NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (sender_id) REFERENCES usuarios(id) ON DELETE CASCADE,
          FOREIGN KEY (recipient_id) REFERENCES usuarios(id) ON DELETE CASCADE,
          INDEX idx_direct_messages_pair (sender_id, recipient_id, id),
          INDEX idx_direct_messages_recipient (recipient_id, read_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      logger.info('✅ Tabla "direct_messages" creada');
    } else {
      logger.info('✅ Tabla "direct_messages" verificada');
    }

    if (!watchPartiesExists) {
      await db.query(`
        CREATE TABLE watch_parties (
          id INT AUTO_INCREMENT PRIMARY KEY,
          host_id INT NOT NULL,
          guest_id INT NOT NULL,
          anime_id INT NOT NULL,
          episode INT NOT NULL DEFAULT 1,
          position INT NOT NULL DEFAULT 0,
          status ENUM('active', 'ended') NOT NULL DEFAULT 'active',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          FOREIGN KEY (host_id) REFERENCES usuarios(id) ON DELETE CASCADE,
          FOREIGN KEY (guest_id) REFERENCES usuarios(id) ON DELETE CASCADE,
          FOREIGN KEY (anime_id) REFERENCES animes(id) ON DELETE CASCADE,
          INDEX idx_watch_parties_host (host_id, status),
          INDEX idx_watch_parties_guest (guest_id, status)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      logger.info('✅ Tabla "watch_parties" creada');
    } else {
      logger.info('✅ Tabla "watch_parties" verificada');
    }

    if (!watchPartyMessagesExists) {
      await db.query(`
        CREATE TABLE watch_party_messages (
          id INT AUTO_INCREMENT PRIMARY KEY,
          party_id INT NOT NULL,
          user_id INT NOT NULL,
          content VARCHAR(500) NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (party_id) REFERENCES watch_parties(id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES usuarios(id) ON DELETE CASCADE,
          INDEX idx_watch_party_messages_party (party_id, id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      logger.info('✅ Tabla "watch_party_messages" creada');
    } else {
      logger.info('✅ Tabla "watch_party_messages" verificada');
    }

    // ============================================
    // TABLAS DE LISTAS PERSONALIZADAS
    // ============================================
    if (!animeListsExists) {
      await db.query(`
        CREATE TABLE anime_lists (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id INT NOT NULL,
          nombre VARCHAR(60) NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES usuarios(id) ON DELETE CASCADE,
          UNIQUE KEY unique_list_name (user_id, nombre),
          INDEX idx_anime_lists_user (user_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      logger.info('✅ Tabla "anime_lists" creada');
    } else {
      logger.info('✅ Tabla "anime_lists" verificada');
    }

    if (!animeListItemsExists) {
      await db.query(`
        CREATE TABLE anime_list_items (
          id INT AUTO_INCREMENT PRIMARY KEY,
          list_id INT NOT NULL,
          anime_id INT NOT NULL,
          added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (list_id) REFERENCES anime_lists(id) ON DELETE CASCADE,
          FOREIGN KEY (anime_id) REFERENCES animes(id) ON DELETE CASCADE,
          UNIQUE KEY unique_list_item (list_id, anime_id),
          INDEX idx_anime_list_items_list (list_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      logger.info('✅ Tabla "anime_list_items" creada');
    } else {
      logger.info('✅ Tabla "anime_list_items" verificada');
    }

    if (!tableExists('media')) {
      await db.query(`
        CREATE TABLE media (
          id BIGINT AUTO_INCREMENT PRIMARY KEY,
          path VARCHAR(255) NOT NULL,
          mime VARCHAR(100) NOT NULL,
          bytes LONGBLOB NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY unique_media_path (path)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      logger.info('✅ Tabla "media" creada');
    } else {
      logger.info('✅ Tabla "media" verificada');
    }

    const [userCount] = await db.query('SELECT COUNT(*) as count FROM usuarios');
    const [animeCount] = await db.query('SELECT COUNT(*) as count FROM animes');
    const [scheduleCount] = await db.query('SELECT COUNT(*) as count FROM schedules');
    const [pushCount] = await db.query('SELECT COUNT(*) as count FROM push_subscriptions');

    logger.info(`📊 Usuarios: ${userCount[0].count} | Animes: ${animeCount[0].count} | Horarios: ${scheduleCount[0].count} | Push: ${pushCount[0].count}`);
    logger.info('🎉 Base de datos lista!');

  } catch (error) {
    logger.error('❌ Error inicializando base de datos:', error.message);
    throw error;
  }
}

module.exports = initDatabase;
// ============================================
// authMiddleware con modo DUAL
// Acepta el JWT propio (usuarios viejos) Y Firebase ID Token (usuarios nuevos)
// ============================================

const jwt = require('jsonwebtoken');
const admin = require('../config/firebase');
const db = require('../config/database');
const { t, resolveLanguage } = require('../i18n');
const logger = require('../utils/logger');

async function buildUniqueUsername(displayName, email) {
  const base = (displayName || (email || '').split('@')[0] || 'usuario')
    .replace(/\s+/g, '')
    .slice(0, 40) || 'usuario';

  const [existing] = await db.query('SELECT id FROM usuarios WHERE username = ?', [base]);
  if (existing.length === 0) return base;

  for (let i = 2; i <= 100; i += 1) {
    const suffix = `_${i}`;
    const candidate = `${base.slice(0, 50 - suffix.length)}${suffix}`;
    const [rows] = await db.query('SELECT id FROM usuarios WHERE username = ?', [candidate]);
    if (rows.length === 0) return candidate;
  }

  return `${base.slice(0, 30)}_${Date.now().toString(36)}`;
}

async function createFirebaseUser(decodedFirebase) {
  const email = decodedFirebase.email;
  const username = await buildUniqueUsername(decodedFirebase.name, email);

  try {
    const [result] = await db.query(
      'INSERT INTO usuarios (username, email, password, firebase_uid) VALUES (?, ?, ?, ?)',
      [username, email, 'FIREBASE_AUTH', decodedFirebase.uid]
    );

    return {
      id: result.insertId,
      username,
      email,
      firebase_uid: decodedFirebase.uid
    };
  } catch (error) {
    // Race condition: otro request creó el usuario mientras tanto
    if (error.code === 'ER_DUP_ENTRY') {
      const [rows] = await db.query(
        'SELECT id, username, email, firebase_uid FROM usuarios WHERE firebase_uid = ? OR email = ? LIMIT 1',
        [decodedFirebase.uid, email]
      );
      if (rows.length > 0) return rows[0];

      // Colisión de username: reintentar una vez con un sufijo único
      const retryUsername = `${username.slice(0, 30)}_${Date.now().toString(36)}`;
      const [retryResult] = await db.query(
        'INSERT INTO usuarios (username, email, password, firebase_uid) VALUES (?, ?, ?, ?)',
        [retryUsername, email, 'FIREBASE_AUTH', decodedFirebase.uid]
      );

      return {
        id: retryResult.insertId,
        username: retryUsername,
        email,
        firebase_uid: decodedFirebase.uid
      };
    }
    throw error;
  }
}

// Solo vinculamos un usuario legacy por email si Firebase confirma
// que el email está verificado (o si el proveedor es Google, que lo garantiza).
function canLinkByEmail(decodedFirebase) {
  return decodedFirebase.email_verified === true ||
    decodedFirebase.firebase?.sign_in_provider === 'google.com';
}

const authMiddleware = async (req, res, next) => {
  const lang = resolveLanguage(req);
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      return res.status(401).json({ error: t(lang, 'errors.common.missingToken') });
    }

    const parts = authHeader.split(' ');
    if (parts.length !== 2) {
      return res.status(401).json({ error: t(lang, 'errors.common.invalidTokenFormat') });
    }

    const token = parts[1];

    if (!token || token === 'null' || token === 'undefined') {
      return res.status(401).json({ error: t(lang, 'errors.common.invalidToken') });
    }

    // ============================================
    // INTENTAR PRIMERO: Firebase ID Token
    // La verificación del token se separa de las consultas a DB para que una
    // caída de MySQL devuelva 503 y no un 401 que desloguee al usuario.
    // ============================================
    let decodedFirebase = null;

    if (admin.apps.length) {
      try {
        decodedFirebase = await admin.auth().verifyIdToken(token);
      } catch (firebaseError) {
        // Solo cortamos acá si el token era de Firebase y expiró/fue revocado.
        // Cualquier otro error (p. ej. token JWT legacy) cae al fallback de abajo.
        if (
          firebaseError.code === 'auth/id-token-expired' ||
          firebaseError.code === 'auth/id-token-revoked'
        ) {
          return res.status(401).json({
            error: t(lang, 'errors.common.sessionExpired'),
            code: 'TOKEN_EXPIRED'
          });
        }
      }
    }

    if (decodedFirebase) {
      const firebaseUid = decodedFirebase.uid;
      const email = decodedFirebase.email;

      if (!email) {
        return res.status(401).json({ error: t(lang, 'errors.common.firebaseNoEmail') });
      }

      let user;
      let conflict = null;

      try {
        const [users] = await db.query(
          'SELECT id, username, email, firebase_uid FROM usuarios WHERE firebase_uid = ?',
          [firebaseUid]
        );

        user = users[0];

        if (!user) {
          // No encontrado por firebase_uid — buscar por email antes de crear uno nuevo.
          const [usersByEmail] = await db.query(
            'SELECT id, username, email, firebase_uid FROM usuarios WHERE email = ?',
            [email]
          );

          if (usersByEmail.length > 0) {
            const existing = usersByEmail[0];

            if (existing.firebase_uid && existing.firebase_uid !== firebaseUid) {
              conflict = {
                status: 409,
                body: {
                  error: t(lang, 'errors.common.accountConflict'),
                  code: 'ACCOUNT_CONFLICT'
                }
              };
            } else if (!existing.firebase_uid) {
              if (!canLinkByEmail(decodedFirebase)) {
                conflict = {
                  status: 403,
                  body: {
                    error: t(lang, 'errors.common.emailNotVerified'),
                    code: 'EMAIL_NOT_VERIFIED'
                  }
                };
              } else {
                await db.query(
                  'UPDATE usuarios SET firebase_uid = ? WHERE id = ?',
                  [firebaseUid, existing.id]
                );
                existing.firebase_uid = firebaseUid;
                logger.info('firebase_uid vinculado a un usuario existente (id %d)', existing.id);
                user = existing;
              }
            } else {
              user = existing;
            }
          } else {
            user = await createFirebaseUser(decodedFirebase);
            logger.info('Nuevo usuario Firebase registrado en MySQL (id %d)', user.id);
          }
        }
      } catch (dbError) {
        logger.error('DB error en authMiddleware:', dbError.message);
        return res.status(503).json({
          error: t(lang, 'errors.common.dbUnavailable'),
          code: 'DB_UNAVAILABLE'
        });
      }

      if (conflict) {
        return res.status(conflict.status).json(conflict.body);
      }

      req.user = {
        id: user.id,
        username: user.username || decodedFirebase.name,
        email: user.email,
        firebase_uid: firebaseUid,
        authMethod: 'firebase'
      };

      logger.debug('Auth Firebase OK (id %d)', req.user.id);
      return next();
    }

    // ============================================
    // FALLBACK: JWT propio (usuarios con token viejo)
    // ============================================
    if (!process.env.JWT_SECRET) {
      return res.status(401).json({
        error: t(lang, 'errors.common.legacyAuthDisabled'),
        code: 'LEGACY_AUTH_DISABLED'
      });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (jwtError) {
      if (jwtError.name === 'TokenExpiredError') {
        return res.status(401).json({
          error: t(lang, 'errors.common.sessionExpired'),
          code: 'TOKEN_EXPIRED'
        });
      }
      return res.status(401).json({ error: t(lang, 'errors.common.invalidToken') });
    }

    if (!decoded.id) {
      return res.status(401).json({ error: t(lang, 'errors.common.invalidToken') });
    }

    // Un token legacy puede sobrevivir a una cuenta borrada. Verificamos que el
    // usuario exista para no caer en un FK error no mapeado (500) al escribir.
    let userRow;
    try {
      const [rows] = await db.query(
        'SELECT id, email, username FROM usuarios WHERE id = ? LIMIT 1',
        [decoded.id]
      );
      userRow = rows[0];
    } catch (dbError) {
      logger.error('DB error en authMiddleware (legacy):', dbError.message);
      return res.status(503).json({
        error: t(lang, 'errors.common.dbUnavailable')
      });
    }

    if (!userRow) {
      return res.status(401).json({
        error: t(lang, 'errors.common.userNotFound'),
        code: 'USER_NOT_FOUND'
      });
    }

    req.user = {
      id: decoded.id,
      username: userRow.username || decoded.username,
      email: userRow.email || decoded.email || null,
      authMethod: 'jwt_legacy'
    };

    logger.debug('Auth JWT legacy OK (id %d)', decoded.id);
    return next();

  } catch (error) {
    logger.error('Error en authMiddleware:', error.message);
    return res.status(401).json({ error: t(lang, 'errors.common.authError') });
  }
};

module.exports = authMiddleware;
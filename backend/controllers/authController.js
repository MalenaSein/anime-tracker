const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/database');
const admin = require('../config/firebase');
const {
  isNonEmptyString,
  isValidEmail
} = require('../utils/validation');
const { sendDbErrorOr500 } = require('../utils/dbErrors');
const { getEntitlements } = require('../services/entitlements');
const {
  deleteLocalAvatarUrl,
  deleteLocalBannerUrl,
  deleteLocalClubAvatarUrl,
  deleteLocalClubCoverUrl
} = require('../utils/avatarStorage');
const logger = require('../utils/logger');

const signToken = (user) => {
  if (!process.env.JWT_SECRET) return null;
  return jwt.sign(
    { id: user.id, username: user.username, email: user.email || null },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
};

// ============================================
// REGISTRO DE USUARIO (legacy email + password)
// ============================================
exports.register = async (req, res) => {
  try {
    const { username, email, password } = req.body;

    if (!isNonEmptyString(username) || username.trim().length < 3 || username.trim().length > 50) {
      return res.status(400).json({ error: 'El nombre de usuario debe tener entre 3 y 50 caracteres' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'El email no es válido' });
    }
    if (typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres' });
    }
    if (!process.env.JWT_SECRET) {
      return res.status(503).json({
        error: 'El registro legacy no está disponible. Usá el registro con Firebase.',
        code: 'LEGACY_AUTH_DISABLED'
      });
    }

    const trimmedUsername = username.trim();
    const normalizedEmail = email.trim().toLowerCase();

    const [existingUser] = await db.query(
      'SELECT id FROM usuarios WHERE email = ? OR username = ?',
      [normalizedEmail, trimmedUsername]
    );
    if (existingUser.length > 0) {
      return res.status(400).json({ error: 'Usuario o email ya existe' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const [result] = await db.query(
      'INSERT INTO usuarios (username, email, password) VALUES (?, ?, ?)',
      [trimmedUsername, normalizedEmail, hashedPassword]
    );

    const user = { id: result.insertId, username: trimmedUsername, email: normalizedEmail };

    res.status(201).json({
      message: 'Usuario registrado exitosamente',
      token: signToken(user),
      user
    });

  } catch (error) {
    logger.error('❌ Error en registro:', error);
    return sendDbErrorOr500(res, error);
  }
};

// ============================================
// LOGIN DE USUARIO (legacy email + password)
// ============================================
exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!isValidEmail(email) || typeof password !== 'string') {
      return res.status(400).json({ error: 'Email y contraseña son obligatorios' });
    }
    if (!process.env.JWT_SECRET) {
      return res.status(503).json({
        error: 'El login legacy no está disponible. Iniciá sesión con Firebase.',
        code: 'LEGACY_AUTH_DISABLED'
      });
    }

    const [users] = await db.query(
      'SELECT * FROM usuarios WHERE email = ?',
      [email.trim().toLowerCase()]
    );
    if (users.length === 0) {
      return res.status(401).json({ error: 'Credenciales inválidas' });
    }

    const user = users[0];
    const isValidPassword = await bcrypt.compare(password, user.password);
    if (!isValidPassword) {
      return res.status(401).json({ error: 'Credenciales inválidas' });
    }

    res.json({
      message: 'Login exitoso',
      token: signToken(user),
      user: { id: user.id, username: user.username, email: user.email }
    });

  } catch (error) {
    logger.error('❌ Error en login:', error);
    return sendDbErrorOr500(res, error);
  }
};

// ============================================
// DATOS DEL USUARIO ACTUAL
// ============================================
exports.getMe = async (req, res) => {
  try {
    const [users] = await db.query(
      `SELECT u.id, u.username, u.email, u.password, p.avatar_url, p.accent_color, p.language
       FROM usuarios u
       LEFT JOIN user_profiles p ON p.user_id = u.id
       WHERE u.id = ?`,
      [req.user.id]
    );
    if (users.length === 0) return res.status(404).json({ error: 'Usuario no encontrado' });

    const { password, avatar_url, accent_color, language, ...user } = users[0];

    res.json({
      ...user,
      avatarUrl: avatar_url || null,
      accentColor: accent_color || null,
      language: language || 'es',
      hasPassword: password !== 'FIREBASE_AUTH',
      authMethod: req.user.authMethod,
      entitlements: await getEntitlements(req.user.id)
    });
  } catch (error) {
    logger.error('❌ Error obteniendo usuario:', error);
    return sendDbErrorOr500(res, error);
  }
};

// ============================================
// CAMBIAR NOMBRE DE USUARIO
// ============================================
exports.changeUsername = async (req, res) => {
  try {
    const userId = req.user.id;
    const { newUsername } = req.body;

    if (!isNonEmptyString(newUsername) || newUsername.trim().length < 3 || newUsername.trim().length > 50) {
      return res.status(400).json({ error: 'El nombre de usuario debe tener entre 3 y 50 caracteres' });
    }

    const username = newUsername.trim();

    const [existing] = await db.query(
      'SELECT id FROM usuarios WHERE username = ? AND id != ?',
      [username, userId]
    );
    if (existing.length > 0) {
      return res.status(400).json({ error: 'Ese nombre de usuario ya está en uso' });
    }

    await db.query('UPDATE usuarios SET username = ? WHERE id = ?', [username, userId]);

    // Mantener Firebase sincronizado para que el nombre persista al recargar.
    if (req.user.firebase_uid && admin.apps.length) {
      try {
        await admin.auth().updateUser(req.user.firebase_uid, { displayName: username });
      } catch (firebaseError) {
        logger.error('⚠️ No se pudo actualizar displayName en Firebase:', firebaseError.message);
      }
    }

    const [updatedUser] = await db.query(
      'SELECT id, username, email FROM usuarios WHERE id = ?', [userId]
    );

    const user = updatedUser[0];
    const token = signToken(user);

    res.json({
      message: 'Nombre actualizado',
      ...(token ? { token } : {}),
      user
    });
  } catch (error) {
    logger.error('❌ Error cambiando username:', error);
    return sendDbErrorOr500(res, error);
  }
};

// ============================================
// ELIMINAR CUENTA
// ============================================
exports.deleteAccount = async (req, res) => {
  try {
    const userId = req.user.id;
    const { password } = req.body;

    const [users] = await db.query('SELECT * FROM usuarios WHERE id = ?', [userId]);
    if (users.length === 0) return res.status(404).json({ error: 'Usuario no encontrado' });

    const user = users[0];
    const isFirebaseOnly = Boolean(user.firebase_uid) && user.password === 'FIREBASE_AUTH';

    // Las cuentas creadas por Firebase no tienen contraseña local.
    // Las cuentas legacy (o vinculadas) sí la requieren por seguridad.
    if (!isFirebaseOnly) {
      if (typeof password !== 'string' || !password) {
        return res.status(400).json({ error: 'Debés ingresar tu contraseña' });
      }

      const isValidPassword = await bcrypt.compare(password, user.password);
      if (!isValidPassword) return res.status(401).json({ error: 'Contraseña incorrecta' });
    }

    // Primero eliminamos la fila en MySQL (commit) y luego Firebase.
    // Si Firebase falla, no queda una fila huérfana asociada al email; el
    // usuario puede reintentar el borrado tras volver a iniciar sesión.
    const [profiles] = await db.query(
      'SELECT avatar_url, banner_url FROM user_profiles WHERE user_id = ? LIMIT 1',
      [userId]
    );
    // Imágenes de los clubes del usuario (el borrado en cascada elimina las
    // filas de clubes, pero no las imágenes guardadas en `media`).
    const [ownedClubs] = await db.query(
      'SELECT avatar_url, cover_url FROM clubs WHERE owner_id = ?',
      [userId]
    );
    await db.query('DELETE FROM usuarios WHERE id = ?', [userId]);
    deleteLocalAvatarUrl(profiles[0]?.avatar_url);
    deleteLocalBannerUrl(profiles[0]?.banner_url);
    for (const club of ownedClubs) {
      deleteLocalClubAvatarUrl(club.avatar_url);
      deleteLocalClubCoverUrl(club.cover_url);
    }

    if (user.firebase_uid && admin.apps.length) {
      try {
        await admin.auth().deleteUser(user.firebase_uid);
      } catch (firebaseError) {
        if (firebaseError.code !== 'auth/user-not-found') {
          logger.error('🚨 CRÍTICO: cuenta MySQL eliminada pero Firebase sigue existiendo:', firebaseError.message);
          return res.status(502).json({
            error: 'Se eliminaron tus datos, pero no se pudo cerrar la cuenta de Firebase. Iniciá sesión nuevamente y reintentá.',
            code: 'FIREBASE_DELETE_FAILED'
          });
        }
      }
    }

    res.json({ message: 'Cuenta eliminada exitosamente' });
  } catch (error) {
    logger.error('❌ Error eliminando cuenta:', error);
    return sendDbErrorOr500(res, error);
  }
};
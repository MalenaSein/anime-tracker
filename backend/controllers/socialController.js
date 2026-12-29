const db = require('../config/database');
const { isNonEmptyString, toInteger, isValidHttpsUrl } = require('../utils/validation');
const { sendDbErrorOr500 } = require('../utils/dbErrors');
const {
  parseImageDataUrl,
  saveClubAvatar,
  saveClubCover,
  saveClubPost,
  deleteLocalClubAvatarUrl,
  deleteLocalClubCoverUrl,
  deleteLocalClubPostImageUrl,
  MAX_AVATAR_BYTES,
  MAX_BANNER_BYTES
} = require('../utils/avatarStorage');
const { normalizeReaction } = require('../utils/reactions');
const notificationService = require('../services/notificationService');
const logger = require('../utils/logger');

const SOCIAL_LINK = '?social=friends';

function actorUsername(req) {
  return req.user?.username || 'Un usuario';
}

async function notifySafely(input, context) {
  try {
    await notificationService.notifyUser(input);
  } catch (error) {
    logger.warn(`⚠️ No se pudo crear la notificación (${context}):`, error.message);
  }
}

function parseId(value) {
  return toInteger(value);
}

async function notifyClubMembers({ clubId, actorId, actorName, type, titleKey, bodyKey, params, link }) {
  try {
    const [members] = await db.query(
      'SELECT user_id FROM club_members WHERE club_id = ? AND user_id <> ?',
      [clubId, actorId]
    );
    for (const member of members) {
      await notifySafely({
        userId: member.user_id,
        actorId,
        type,
        titleKey,
        bodyKey,
        params,
        link,
        clubId
      }, type);
    }
  } catch (error) {
    logger.warn('⚠️ No se pudieron notificar los miembros del club:', error.message);
  }
}

async function fetchFriendsPayload(userId) {
  const [friends] = await db.query(
    `SELECT f.id AS friendship_id,
            u.id AS user_id, u.username, p.avatar_url,
            f.updated_at AS since
     FROM friendships f
     JOIN usuarios u ON u.id = IF(f.requester_id = ?, f.addressee_id, f.requester_id)
     LEFT JOIN user_profiles p ON p.user_id = u.id
     WHERE (f.requester_id = ? OR f.addressee_id = ?) AND f.status = 'accepted'
     ORDER BY f.updated_at DESC`,
    [userId, userId, userId]
  );

  const [incoming] = await db.query(
    `SELECT f.id AS request_id, u.id AS user_id, u.username, p.avatar_url, f.created_at
     FROM friendships f
     JOIN usuarios u ON u.id = f.requester_id
     LEFT JOIN user_profiles p ON p.user_id = u.id
     WHERE f.addressee_id = ? AND f.status = 'pending'
     ORDER BY f.created_at DESC`,
    [userId]
  );

  const [outgoing] = await db.query(
    `SELECT f.id AS request_id, u.id AS user_id, u.username, p.avatar_url, f.created_at
     FROM friendships f
     JOIN usuarios u ON u.id = f.addressee_id
     LEFT JOIN user_profiles p ON p.user_id = u.id
     WHERE f.requester_id = ? AND f.status = 'pending'
     ORDER BY f.created_at DESC`,
    [userId]
  );

  return { friends, friendsCount: friends.length, incoming, outgoing };
}

async function fetchClub(clubId, userId) {
  const [rows] = await db.query(
    `SELECT c.id, c.name, c.description, c.owner_id, c.is_private, c.avatar_url, c.cover_url, c.created_at,
            u.username AS owner_username, p.avatar_url AS owner_avatar,
            (SELECT COUNT(*) FROM club_members cm WHERE cm.club_id = c.id) AS member_count,
            EXISTS(SELECT 1 FROM club_members cme WHERE cme.club_id = c.id AND cme.user_id = ?) AS joined
     FROM clubs c
     JOIN usuarios u ON u.id = c.owner_id
     LEFT JOIN user_profiles p ON p.user_id = c.owner_id
     WHERE c.id = ?`,
    [userId, clubId]
  );

  if (rows.length === 0) return null;

  return {
    ...rows[0],
    is_private: Boolean(Number(rows[0].is_private)),
    member_count: Number(rows[0].member_count),
    joined: Boolean(Number(rows[0].joined))
  };
}

async function fetchClubMembers(clubId) {
  const [members] = await db.query(
    `SELECT u.id AS user_id, u.username, p.avatar_url, cm.role, cm.joined_at
     FROM club_members cm
     JOIN usuarios u ON u.id = cm.user_id
     LEFT JOIN user_profiles p ON p.user_id = u.id
     WHERE cm.club_id = ?
     ORDER BY cm.role = 'owner' DESC, cm.joined_at ASC`,
    [clubId]
  );
  return members;
}

function normalizeClubText(value, maxLength) {
  if (typeof value !== 'string') return { error: 'El contenido es obligatorio' };
  const content = value.trim();
  if (!content) return { error: 'El contenido no puede estar vacío' };
  if (content.length > maxLength) {
    return { error: `El contenido no puede superar los ${maxLength} caracteres` };
  }
  return { content };
}

async function fetchClubAccess(clubId, userId) {
  const [rows] = await db.query(
    `SELECT c.id, c.name AS club_name, c.owner_id, cm.role
     FROM clubs c
     LEFT JOIN club_members cm ON cm.club_id = c.id AND cm.user_id = ?
     WHERE c.id = ?`,
    [userId, clubId]
  );
  if (rows.length === 0) return null;

  const row = rows[0];
  const ownerId = Number(row.owner_id);
  const isOwner = ownerId === Number(userId);
  return {
    isOwner,
    isMember: isOwner || Boolean(row.role)
  };
}

function canDeleteClubContent(row, userId, access) {
  return Number(row.user_id) === Number(userId) || access.isOwner;
}

function mapClubContent(row, userId, access) {
  return {
    ...row,
    user_id: Number(row.user_id),
    can_delete: canDeleteClubContent(row, userId, access)
  };
}

function summarizeReactionRows(rows) {
  const reactions = {};
  let myReaction = null;
  for (const row of rows) {
    const count = Number(row.count) || 0;
    if (count > 0) reactions[row.reaction_type] = count;
    if (Number(row.reacted)) myReaction = row.reaction_type;
  }
  return { reactions, my_reaction: myReaction };
}

async function attachPostReactions(posts, userId, executor = db) {
  if (posts.length === 0) return posts;
  const ids = [...new Set(posts.map((post) => Number(post.id)).filter(Number.isFinite))];
  if (ids.length === 0) {
    return posts.map((post) => ({ ...post, reactions: {}, my_reaction: null }));
  }
  const placeholders = ids.map(() => '?').join(', ');
  const [rows] = await executor.query(
    `SELECT post_id, reaction_type, COUNT(DISTINCT user_id) AS count,
            MAX(user_id = ?) AS reacted
     FROM club_post_reactions
     WHERE post_id IN (${placeholders})
     GROUP BY post_id, reaction_type`,
    [userId, ...ids]
  );
  const byPost = new Map();
  for (const row of rows) {
    const postId = Number(row.post_id);
    if (!byPost.has(postId)) byPost.set(postId, []);
    byPost.get(postId).push(row);
  }
  return posts.map((post) => {
    const summary = summarizeReactionRows(byPost.get(Number(post.id)) || []);
    return { ...post, reactions: summary.reactions, my_reaction: summary.my_reaction };
  });
}

async function fetchPostReactions(postId, userId, executor = db) {
  const [rows] = await executor.query(
    `SELECT reaction_type, COUNT(DISTINCT user_id) AS count,
            MAX(user_id = ?) AS reacted
     FROM club_post_reactions
     WHERE post_id = ?
     GROUP BY reaction_type`,
    [userId, postId]
  );
  return summarizeReactionRows(rows);
}

async function resolveClubPostForReaction(req, res) {
  const clubId = parseId(req.params.id);
  const postId = parseId(req.params.postId);
  if (clubId === null || postId === null) {
    res.status(400).json({ error: 'Publicación inválida' });
    return null;
  }

  const access = await fetchClubAccess(clubId, req.user.id);
  if (!access) {
    res.status(404).json({ error: 'Club no encontrado' });
    return null;
  }
  if (!access.isMember) {
    res.status(403).json({ error: 'Tenés que ser miembro del club para reaccionar' });
    return null;
  }

  const [rows] = await db.query(
    'SELECT id FROM club_posts WHERE id = ? AND club_id = ? LIMIT 1',
    [postId, clubId]
  );
  if (rows.length === 0) {
    res.status(404).json({ error: 'Publicación no encontrada' });
    return null;
  }

  return { clubId, postId };
}

async function fetchClubPostRow(postId, clubId, executor = db) {
  const [rows] = await executor.query(
    `SELECT p.id, p.club_id, p.user_id, p.content, p.image_url, p.created_at,
            u.username, pr.avatar_url
     FROM club_posts p
     JOIN usuarios u ON u.id = p.user_id
     LEFT JOIN user_profiles pr ON pr.user_id = p.user_id
     WHERE p.id = ? AND p.club_id = ?
     LIMIT 1`,
    [postId, clubId]
  );
  return rows[0] || null;
}

async function fetchClubMessageRow(messageId, clubId) {
  const [rows] = await db.query(
    `SELECT m.id, m.club_id, m.user_id, m.content, m.created_at,
            u.username, pr.avatar_url
     FROM club_messages m
     JOIN usuarios u ON u.id = m.user_id
     LEFT JOIN user_profiles pr ON pr.user_id = m.user_id
     WHERE m.id = ? AND m.club_id = ?
     LIMIT 1`,
    [messageId, clubId]
  );
  return rows[0] || null;
}

exports.searchUsers = async (req, res) => {
  try {
    const userId = req.user.id;
    const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (query.length < 2) {
      return res.status(400).json({ error: 'Ingresá al menos 2 caracteres para buscar usuarios' });
    }
    if (query.length > 50) {
      return res.status(400).json({ error: 'El término de búsqueda no puede superar los 50 caracteres' });
    }

    const [rows] = await db.query(
      `SELECT u.id, u.username, p.avatar_url, f.status, f.requester_id
       FROM usuarios u
       LEFT JOIN user_profiles p ON p.user_id = u.id
       LEFT JOIN friendships f
         ON (f.requester_id = ? AND f.addressee_id = u.id)
         OR (f.requester_id = u.id AND f.addressee_id = ?)
       WHERE u.id <> ? AND u.username LIKE ?
       ORDER BY u.username ASC
       LIMIT 20`,
      [userId, userId, userId, `%${query}%`]
    );

    const users = rows.map((row) => {
      let friendship = 'none';
      if (row.status === 'accepted') friendship = 'friends';
      else if (row.status === 'pending' && row.requester_id === userId) friendship = 'outgoing';
      else if (row.status === 'pending') friendship = 'incoming';
      return {
        id: row.id,
        username: row.username,
        avatar_url: row.avatar_url,
        friendship
      };
    });

    res.json({ users });
  } catch (error) {
    logger.error('❌ Error buscando usuarios:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.getFriends = async (req, res) => {
  try {
    res.json(await fetchFriendsPayload(req.user.id));
  } catch (error) {
    logger.error('❌ Error obteniendo amigos:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.sendFriendRequest = async (req, res) => {
  try {
    const userId = req.user.id;
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    if (!isNonEmptyString(username) || username.length > 50) {
      return res.status(400).json({ error: 'Usuario inválido' });
    }

    const [users] = await db.query(
      'SELECT id, username FROM usuarios WHERE username = ?',
      [username]
    );
    if (users.length === 0) {
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }

    const target = users[0];
    if (target.id === userId) {
      return res.status(400).json({ error: 'No podés agregarte a vos mismo' });
    }

    const [existing] = await db.query(
      `SELECT id, requester_id, addressee_id, status
       FROM friendships
       WHERE (requester_id = ? AND addressee_id = ?)
          OR (requester_id = ? AND addressee_id = ?)
       LIMIT 1`,
      [userId, target.id, target.id, userId]
    );

    if (existing.length > 0) {
      const row = existing[0];
      if (row.status === 'accepted') {
        return res.status(409).json({ error: 'Ya son amigos' });
      }
      if (row.requester_id === userId) {
        return res.status(409).json({ error: 'Ya enviaste una solicitud' });
      }
      await db.query(
        `UPDATE friendships SET status = 'accepted', updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [row.id]
      );
      await notifySafely({
        userId: row.requester_id,
        actorId: userId,
        type: 'friend_accepted',
        titleKey: 'notifications.friendAccepted.title',
        bodyKey: 'notifications.friendAccepted.body',
        params: { actor: actorUsername(req) },
        link: SOCIAL_LINK
      }, 'aceptar solicitud inversa');
      return res.json({ status: 'accepted', message: `Ahora son amigos con ${target.username}` });
    }

    await db.query(
      `INSERT INTO friendships (requester_id, addressee_id, status) VALUES (?, ?, 'pending')`,
      [userId, target.id]
    );
    await notifySafely({
      userId: target.id,
      actorId: userId,
      type: 'friend_request',
      titleKey: 'notifications.friendRequest.title',
      bodyKey: 'notifications.friendRequest.body',
      params: { actor: actorUsername(req) },
      link: SOCIAL_LINK
    }, 'enviar solicitud');
    res.status(201).json({ status: 'pending', message: 'Solicitud enviada' });
  } catch (error) {
    logger.error('❌ Error enviando solicitud de amistad:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.respondFriendRequest = async (req, res) => {
  try {
    const userId = req.user.id;
    const requestId = parseId(req.body?.request_id);
    const accept = req.body?.accept;
    if (requestId === null) {
      return res.status(400).json({ error: 'Solicitud inválida' });
    }
    if (typeof accept !== 'boolean') {
      return res.status(400).json({ error: 'accept debe ser booleano' });
    }

    const [rows] = await db.query(
      `SELECT id, status, requester_id FROM friendships WHERE id = ? AND addressee_id = ?`,
      [requestId, userId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Solicitud no encontrada' });
    }
    if (rows[0].status !== 'pending') {
      return res.status(409).json({ error: 'La solicitud ya fue respondida' });
    }

    if (accept) {
      await db.query(
        `UPDATE friendships SET status = 'accepted', updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [requestId]
      );
      await notifySafely({
        userId: rows[0].requester_id,
        actorId: userId,
        type: 'friend_accepted',
        titleKey: 'notifications.friendAccepted.title',
        bodyKey: 'notifications.friendAccepted.body',
        params: { actor: actorUsername(req) },
        link: SOCIAL_LINK
      }, 'aceptar solicitud');
      return res.json({ status: 'accepted' });
    }

    await db.query('DELETE FROM friendships WHERE id = ?', [requestId]);
    res.json({ status: 'rejected' });
  } catch (error) {
    logger.error('❌ Error respondiendo solicitud:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.removeFriend = async (req, res) => {
  try {
    const userId = req.user.id;
    const friendId = parseId(req.params.friendId);
    if (friendId === null) {
      return res.status(400).json({ error: 'Usuario inválido' });
    }
    if (friendId === userId) {
      return res.status(400).json({ error: 'Usuario inválido' });
    }

    const [result] = await db.query(
      `DELETE FROM friendships
       WHERE (status = 'accepted' AND ((requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)))
          OR (status = 'pending' AND requester_id = ? AND addressee_id = ?)`,
      [userId, friendId, friendId, userId, userId, friendId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'No existe esa amistad o solicitud' });
    }

    res.json({ message: 'Amistad o solicitud eliminada' });
  } catch (error) {
    logger.error('❌ Error eliminando amistad:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.getClubs = async (req, res) => {
  try {
    const userId = req.user.id;
    const requestQuery = req.query || {};
    const query = typeof requestQuery.q === 'string' ? requestQuery.q.trim() : '';
    const visibility = requestQuery.visibility === 'public' ? 'public' : 'all';
    const limitRaw = toInteger(requestQuery.limit);
    const limit = limitRaw !== null && limitRaw > 0 && limitRaw <= 100 ? limitRaw : 50;
    const offsetRaw = toInteger(requestQuery.offset);
    const offset = offsetRaw !== null && offsetRaw >= 0 ? offsetRaw : 0;
    const params = [userId];

    let sql = `SELECT c.id, c.name, c.description, c.owner_id, c.is_private, c.avatar_url, c.cover_url, c.created_at,
                      u.username AS owner_username,
                      (SELECT COUNT(*) FROM club_members cm WHERE cm.club_id = c.id) AS member_count,
                      EXISTS(SELECT 1 FROM club_members cme WHERE cme.club_id = c.id AND cme.user_id = ?) AS joined
               FROM clubs c
               JOIN usuarios u ON u.id = c.owner_id`;

    const conditions = [];
    // Los clubes privados solo son visibles para sus miembros (o dueño).
    if (visibility === 'public') {
      conditions.push('c.is_private = 0');
    } else {
      conditions.push(`(c.is_private = 0 OR EXISTS(
        SELECT 1 FROM club_members cmv WHERE cmv.club_id = c.id AND cmv.user_id = ?
      ))`);
      params.push(userId);
    }

    if (query) {
      if (query.length > 80) {
        return res.status(400).json({ error: 'Búsqueda demasiada larga' });
      }
      conditions.push('(c.name LIKE ? OR c.description LIKE ?)');
      params.push(`%${query}%`, `%${query}%`);
    }

    sql += ` WHERE ${conditions.join(' AND ')}`;

    sql += ` ORDER BY joined DESC, member_count DESC, c.created_at DESC LIMIT ${limit + 1} OFFSET ${offset}`;
    const [rows] = await db.query(sql, params);

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;

    res.json({
      clubs: page.map((row) => ({
        ...row,
        is_private: Boolean(Number(row.is_private)),
        member_count: Number(row.member_count),
        joined: Boolean(Number(row.joined))
      })),
      hasMore,
      nextOffset: offset + page.length
    });
  } catch (error) {
    logger.error('❌ Error listando clubes:', error);
    return sendDbErrorOr500(res, error);
  }
};

// Resuelve el valor de una imagen de club a una ruta/URL almacenable.
// Acepta: undefined (sin cambios), null/'' (limpiar), data URL base64
// (sube archivo) o URL https válida.
function resolveClubImage(value, currentUrl, kind, clubId, executor = db) {
  if (value === undefined) {
    return { url: currentUrl };
  }
  if (value === null || value === '') {
    return { url: null, removed: currentUrl };
  }
  if (typeof value !== 'string') {
    return { error: 'Imagen inválida' };
  }
  if (value.startsWith('data:')) {
    const maxBytes = kind === 'cover' ? MAX_BANNER_BYTES : MAX_AVATAR_BYTES;
    const parsed = parseImageDataUrl(value, maxBytes);
    if (!parsed) {
      const megabytes = Math.max(1, Math.round(maxBytes / (1024 * 1024)));
      return { error: `Imagen inválida. Usá PNG, JPG o WebP de hasta ${megabytes} MB` };
    }
    const save = kind === 'cover' ? saveClubCover : saveClubAvatar;
    return save(clubId, parsed.buffer, parsed.ext, executor)
      .then((url) => ({ url, removed: currentUrl }));
  }
  if (isValidHttpsUrl(value)) {
    return { url: value.trim(), removed: currentUrl };
  }
  return { error: 'La URL de la imagen debe ser https válida' };
}

function deleteClubImageUrl(kind, url) {
  if (!url) return;
  if (kind === 'cover') deleteLocalClubCoverUrl(url);
  else deleteLocalClubAvatarUrl(url);
}

exports.createClub = async (req, res) => {
  let connection;
  try {
    const userId = req.user.id;
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const isPrivate = req.body?.is_private === true;

    if (!isNonEmptyString(name) || name.length < 3 || name.length > 80) {
      return res.status(400).json({ error: 'El nombre del club debe tener entre 3 y 80 caracteres' });
    }
    if (description.length > 300) {
      return res.status(400).json({ error: 'La descripción no puede superar los 300 caracteres' });
    }
    if (req.body?.is_private !== undefined && typeof req.body.is_private !== 'boolean') {
      return res.status(400).json({ error: 'is_private debe ser booleano' });
    }

    const [existing] = await db.query(
      'SELECT id FROM clubs WHERE LOWER(name) = LOWER(?)',
      [name]
    );
    if (existing.length > 0) {
      return res.status(409).json({ error: 'Ya existe un club con ese nombre' });
    }

    connection = await db.getConnection();
    await connection.beginTransaction();
    const [result] = await connection.query(
      'INSERT INTO clubs (name, description, owner_id, is_private) VALUES (?, ?, ?, ?)',
      [name, description || null, userId, isPrivate]
    );
    await connection.query(
      `INSERT INTO club_members (club_id, user_id, role) VALUES (?, ?, 'owner')`,
      [result.insertId, userId]
    );

    // Imágenes opcionales (data URL base64 o URL https). Se resuelven después
    // del insert para poder nombrar los archivos con el id del club.
    const avatarResult = await resolveClubImage(req.body?.avatar_url, null, 'avatar', result.insertId, connection);
    if (avatarResult.error) {
      await connection.rollback();
      return res.status(400).json({ error: avatarResult.error });
    }
    const coverResult = await resolveClubImage(req.body?.cover_url, null, 'cover', result.insertId, connection);
    if (coverResult.error) {
      await connection.rollback();
      return res.status(400).json({ error: coverResult.error });
    }
    if (avatarResult.url || coverResult.url) {
      await connection.query(
        'UPDATE clubs SET avatar_url = ?, cover_url = ? WHERE id = ?',
        [avatarResult.url, coverResult.url, result.insertId]
      );
    }
    await connection.commit();

    const club = await fetchClub(result.insertId, userId);
    res.status(201).json(club);
  } catch (error) {
    if (connection) await connection.rollback().catch(() => {});
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Ya existe un club con ese nombre' });
    }
    logger.error('❌ Error creando club:', error);
    return sendDbErrorOr500(res, error);
  } finally {
    if (connection) connection.release();
  }
};

exports.updateClub = async (req, res) => {
  try {
    const userId = req.user.id;
    const clubId = parseId(req.params.id);
    if (clubId === null) {
      return res.status(400).json({ error: 'Club inválido' });
    }

    const [rows] = await db.query(
      'SELECT id, name, description, is_private, avatar_url, cover_url, owner_id FROM clubs WHERE id = ?',
      [clubId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Club no encontrado' });
    }
    const current = rows[0];
    if (Number(current.owner_id) !== Number(userId)) {
      return res.status(403).json({ error: 'Solo el dueño puede editar el club' });
    }

    const body = req.body || {};

    let name = current.name;
    if (body.name !== undefined) {
      name = typeof body.name === 'string' ? body.name.trim() : '';
      if (!isNonEmptyString(name) || name.length < 3 || name.length > 80) {
        return res.status(400).json({ error: 'El nombre del club debe tener entre 3 y 80 caracteres' });
      }
      const [existing] = await db.query(
        'SELECT id FROM clubs WHERE LOWER(name) = LOWER(?) AND id <> ?',
        [name, clubId]
      );
      if (existing.length > 0) {
        return res.status(409).json({ error: 'Ya existe un club con ese nombre' });
      }
    }

    let description = current.description;
    if (body.description !== undefined) {
      description = typeof body.description === 'string' ? body.description.trim() : '';
      if (description.length > 300) {
        return res.status(400).json({ error: 'La descripción no puede superar los 300 caracteres' });
      }
    }

    let isPrivate = Boolean(Number(current.is_private));
    if (body.is_private !== undefined) {
      if (typeof body.is_private !== 'boolean') {
        return res.status(400).json({ error: 'is_private debe ser booleano' });
      }
      isPrivate = body.is_private;
    }

    const avatarResult = await resolveClubImage(body.avatar_url, current.avatar_url, 'avatar', clubId);
    if (avatarResult.error) {
      return res.status(400).json({ error: avatarResult.error });
    }
    const coverResult = await resolveClubImage(body.cover_url, current.cover_url, 'cover', clubId);
    if (coverResult.error) {
      return res.status(400).json({ error: coverResult.error });
    }

    await db.query(
      `UPDATE clubs SET name = ?, description = ?, is_private = ?, avatar_url = ?, cover_url = ?
       WHERE id = ?`,
      [name, description || null, isPrivate, avatarResult.url, coverResult.url, clubId]
    );

    if (avatarResult.removed && avatarResult.removed !== avatarResult.url) {
      deleteClubImageUrl('avatar', avatarResult.removed);
    }
    if (coverResult.removed && coverResult.removed !== coverResult.url) {
      deleteClubImageUrl('cover', coverResult.removed);
    }

    res.json(await fetchClub(clubId, userId));
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Ya existe un club con ese nombre' });
    }
    logger.error('❌ Error actualizando club:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.getClub = async (req, res) => {
  try {
    const clubId = parseId(req.params.id);
    if (clubId === null) {
      return res.status(400).json({ error: 'Club inválido' });
    }
    const club = await fetchClub(clubId, req.user.id);
    if (!club) {
      return res.status(404).json({ error: 'Club no encontrado' });
    }
    // Los clubes privados solo son accesibles para sus miembros/dueño.
    if (club.is_private && !club.joined) {
      return res.status(403).json({ error: 'Este club es privado; necesitás una invitación' });
    }
    // La lista de miembros solo se expone a quienes pertenecen al club.
    if (!club.joined) {
      return res.json({ ...club, members: [], membersRestricted: true });
    }
    res.json({ ...club, members: await fetchClubMembers(clubId) });
  } catch (error) {
    logger.error('❌ Error obteniendo club:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.joinClub = async (req, res) => {
  try {
    const userId = req.user.id;
    const clubId = parseId(req.params.id);
    if (clubId === null) {
      return res.status(400).json({ error: 'Club inválido' });
    }

    const [rows] = await db.query('SELECT id, is_private FROM clubs WHERE id = ?', [clubId]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Club no encontrado' });
    }
    if (Boolean(Number(rows[0].is_private))) {
      return res.status(403).json({ error: 'Este club es privado; necesitás una invitación' });
    }

    await db.query(
      `INSERT IGNORE INTO club_members (club_id, user_id, role) VALUES (?, ?, 'member')`,
      [clubId, userId]
    );

    const club = await fetchClub(clubId, userId);
    res.json({ ...club, members: await fetchClubMembers(clubId) });
  } catch (error) {
    logger.error('❌ Error uniéndose al club:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.leaveClub = async (req, res) => {
  try {
    const userId = req.user.id;
    const clubId = parseId(req.params.id);
    if (clubId === null) {
      return res.status(400).json({ error: 'Club inválido' });
    }

    const [rows] = await db.query('SELECT owner_id FROM clubs WHERE id = ?', [clubId]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Club no encontrado' });
    }
    if (rows[0].owner_id === userId) {
      return res.status(400).json({ error: 'El dueño no puede salir del club; podés eliminarlo' });
    }

    await db.query(
      'DELETE FROM club_members WHERE club_id = ? AND user_id = ?',
      [clubId, userId]
    );
    // Al salir, se limpia cualquier invitación para que reintegrarse
    // a un club privado vuelva a requerir una invitación.
    await db.query(
      'DELETE FROM club_invitations WHERE club_id = ? AND invitee_id = ?',
      [clubId, userId]
    ).catch(() => {});
    res.json({ message: 'Saliste del club', joined: false });
  } catch (error) {
    logger.error('❌ Error saliendo del club:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.deleteClub = async (req, res) => {
  try {
    const userId = req.user.id;
    const clubId = parseId(req.params.id);
    if (clubId === null) {
      return res.status(400).json({ error: 'Club inválido' });
    }

    const [rows] = await db.query('SELECT owner_id, avatar_url, cover_url FROM clubs WHERE id = ?', [clubId]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Club no encontrado' });
    }
    if (rows[0].owner_id !== userId) {
      return res.status(403).json({ error: 'Solo el dueño puede eliminar el club' });
    }

    const [postImages] = await db.query(
      'SELECT image_url FROM club_posts WHERE club_id = ? AND image_url IS NOT NULL',
      [clubId]
    );

    await db.query('DELETE FROM clubs WHERE id = ? AND owner_id = ?', [clubId, userId]);
    // El borrado en cascada elimina las filas de clubes, pero no las imágenes
    // guardadas en `media`: las limpiamos explícitamente para no dejar huérfanas.
    deleteLocalClubAvatarUrl(rows[0].avatar_url);
    deleteLocalClubCoverUrl(rows[0].cover_url);
    postImages.forEach((post) => deleteLocalClubPostImageUrl(post.image_url));
    res.json({ message: 'Club eliminado' });
  } catch (error) {
    logger.error('❌ Error eliminando club:', error);
    return sendDbErrorOr500(res, error);
  }
};

// ============================================
// INVITACIONES A CLUBES
// ============================================

exports.inviteToClub = async (req, res) => {
  try {
    const userId = req.user.id;
    const clubId = parseId(req.params.id);
    if (clubId === null) {
      return res.status(400).json({ error: 'Club inválido' });
    }

    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    if (!isNonEmptyString(username) || username.length > 50) {
      return res.status(400).json({ error: 'Usuario inválido' });
    }

    const access = await fetchClubAccess(clubId, userId);
    if (!access) return res.status(404).json({ error: 'Club no encontrado' });
    if (!access.isOwner) {
      return res.status(403).json({ error: 'Solo el dueño puede invitar' });
    }

    const [users] = await db.query(
      'SELECT id, username FROM usuarios WHERE username = ?',
      [username]
    );
    if (users.length === 0) {
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }
    const target = users[0];
    if (Number(target.id) === Number(userId)) {
      return res.status(400).json({ error: 'Ya sos miembro del club' });
    }

    const [members] = await db.query(
      'SELECT 1 FROM club_members WHERE club_id = ? AND user_id = ? LIMIT 1',
      [clubId, target.id]
    );
    if (members.length > 0) {
      return res.status(409).json({ error: 'Ese usuario ya es miembro del club' });
    }

    await db.query(
      `INSERT INTO club_invitations (club_id, inviter_id, invitee_id, status)
       VALUES (?, ?, ?, 'pending')
       ON DUPLICATE KEY UPDATE
         inviter_id = VALUES(inviter_id),
         status = 'pending',
         updated_at = CURRENT_TIMESTAMP`,
      [clubId, userId, target.id]
    );

    await notifySafely({
      userId: target.id,
      actorId: userId,
      type: 'club_invite',
      titleKey: 'notifications.clubInvite.title',
      bodyKey: 'notifications.clubInvite.body',
      params: { actor: actorUsername(req), club: access.club_name },
      link: `?view=clubs&club=${clubId}`,
      clubId
    }, 'invitar a club');

    res.status(201).json({
      message: `Invitación enviada a ${target.username}`,
      invitee: { user_id: Number(target.id), username: target.username }
    });
  } catch (error) {
    logger.error('❌ Error invitando al club:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.getClubInvitations = async (req, res) => {
  try {
    const userId = req.user.id;
    const clubId = parseId(req.params.id);
    if (clubId === null) {
      return res.status(400).json({ error: 'Club inválido' });
    }

    const access = await fetchClubAccess(clubId, userId);
    if (!access) return res.status(404).json({ error: 'Club no encontrado' });
    if (!access.isOwner) {
      return res.status(403).json({ error: 'Solo el dueño puede ver las invitaciones' });
    }

    const [rows] = await db.query(
      `SELECT ci.id, ci.invitee_id AS user_id, u.username, p.avatar_url, ci.created_at
       FROM club_invitations ci
       JOIN usuarios u ON u.id = ci.invitee_id
       LEFT JOIN user_profiles p ON p.user_id = ci.invitee_id
       WHERE ci.club_id = ? AND ci.status = 'pending'
       ORDER BY ci.created_at DESC`,
      [clubId]
    );

    res.json({ invitations: rows });
  } catch (error) {
    logger.error('❌ Error obteniendo invitaciones del club:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.getMyInvitations = async (req, res) => {
  try {
    const userId = req.user.id;
    const [rows] = await db.query(
      `SELECT ci.id, ci.club_id, ci.created_at,
              c.name AS club_name, c.description AS club_description,
              c.is_private, c.avatar_url, c.cover_url, u.username AS inviter_username,
              (SELECT COUNT(*) FROM club_members cm WHERE cm.club_id = c.id) AS member_count
       FROM club_invitations ci
       JOIN clubs c ON c.id = ci.club_id
       JOIN usuarios u ON u.id = ci.inviter_id
       WHERE ci.invitee_id = ? AND ci.status = 'pending'
       ORDER BY ci.created_at DESC`,
      [userId]
    );

    res.json({
      invitations: rows.map((row) => ({
        ...row,
        is_private: Boolean(Number(row.is_private)),
        member_count: Number(row.member_count)
      }))
    });
  } catch (error) {
    logger.error('❌ Error obteniendo invitaciones:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.respondClubInvitation = async (req, res) => {
  let connection;
  try {
    const userId = req.user.id;
    const invitationId = parseId(req.params.invitationId);
    if (invitationId === null) {
      return res.status(400).json({ error: 'Invitación inválida' });
    }
    const accept = req.body?.accept === true;

    const [rows] = await db.query(
      `SELECT ci.id, ci.club_id, ci.invitee_id, ci.status, c.name AS club_name
       FROM club_invitations ci
       JOIN clubs c ON c.id = ci.club_id
       WHERE ci.id = ?`,
      [invitationId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Invitación no encontrada' });
    }

    const invitation = rows[0];
    if (Number(invitation.invitee_id) !== Number(userId)) {
      return res.status(403).json({ error: 'Esta invitación no es para vos' });
    }
    if (invitation.status !== 'pending') {
      return res.status(409).json({ error: 'La invitación ya fue respondida' });
    }

    if (!accept) {
      await db.query(
        `UPDATE club_invitations SET status = 'declined', updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [invitationId]
      );
      return res.json({ status: 'declined', message: `Rechazaste la invitación a ${invitation.club_name}` });
    }

    connection = await db.getConnection();
    await connection.beginTransaction();
    await connection.query(
      `INSERT IGNORE INTO club_members (club_id, user_id, role) VALUES (?, ?, 'member')`,
      [invitation.club_id, userId]
    );
    await connection.query(
      `UPDATE club_invitations SET status = 'accepted', updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [invitationId]
    );
    await connection.commit();

    const club = await fetchClub(invitation.club_id, userId);
    res.json({
      status: 'accepted',
      message: `Te uniste a ${invitation.club_name}`,
      club: { ...club, members: await fetchClubMembers(invitation.club_id) }
    });
  } catch (error) {
    if (connection) await connection.rollback().catch(() => {});
    logger.error('❌ Error respondiendo invitación:', error);
    return sendDbErrorOr500(res, error);
  } finally {
    if (connection) connection.release();
  }
};

exports.getClubPosts = async (req, res) => {
  try {
    const clubId = parseId(req.params.id);
    if (clubId === null) {
      return res.status(400).json({ error: 'Club inválido' });
    }

    const access = await fetchClubAccess(clubId, req.user.id);
    if (!access) return res.status(404).json({ error: 'Club no encontrado' });
    if (!access.isMember) {
      return res.status(403).json({ error: 'Tenés que unirte al club para ver las publicaciones' });
    }

    const query = req.query || {};
    const limitRaw = toInteger(query.limit);
    const limit = limitRaw !== null && limitRaw > 0 && limitRaw <= 50 ? limitRaw : 30;
    const before = toInteger(query.before);

    const params = [clubId];
    let sql = `SELECT p.id, p.club_id, p.user_id, p.content, p.image_url, p.created_at,
              u.username, pr.avatar_url
       FROM club_posts p
       JOIN usuarios u ON u.id = p.user_id
       LEFT JOIN user_profiles pr ON pr.user_id = p.user_id
       WHERE p.club_id = ?`;

    if (before !== null && before > 0) {
      sql += ' AND p.id < ?';
      params.push(before);
    }

    sql += ` ORDER BY p.id DESC LIMIT ${limit + 1}`;
    const [rows] = await db.query(sql, params);

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const mappedPosts = page.map((row) => mapClubContent(row, req.user.id, access));
    const posts = await attachPostReactions(mappedPosts, req.user.id);

    res.json({
      posts,
      hasMore,
      nextCursor: hasMore ? page[page.length - 1].id : null
    });
  } catch (error) {
    logger.error('❌ Error obteniendo publicaciones del club:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.createClubPost = async (req, res) => {
  let connection;
  try {
    const clubId = parseId(req.params.id);
    if (clubId === null) {
      return res.status(400).json({ error: 'Club inválido' });
    }

    const rawContent = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
    if (rawContent.length > 1000) {
      return res.status(400).json({ error: 'El contenido no puede superar los 1000 caracteres' });
    }

    const rawImage = req.body?.image;
    const hasImage = typeof rawImage === 'string' && rawImage.trim() !== '';
    if (!rawContent && !hasImage) {
      return res.status(400).json({ error: 'La publicación necesita un texto o una imagen' });
    }

    const access = await fetchClubAccess(clubId, req.user.id);
    if (!access) return res.status(404).json({ error: 'Club no encontrado' });
    if (!access.isMember) {
      return res.status(403).json({ error: 'Tenés que unirte al club para publicar' });
    }

    let imagePayload = null;
    let externalImageUrl = null;
    if (hasImage) {
      if (rawImage.startsWith('data:')) {
        const parsed = parseImageDataUrl(rawImage, MAX_BANNER_BYTES);
        if (!parsed) {
          return res.status(400).json({ error: 'Imagen inválida. Usá PNG, JPG o WebP de hasta 2 MB' });
        }
        imagePayload = parsed;
      } else if (isValidHttpsUrl(rawImage)) {
        externalImageUrl = rawImage.trim();
      } else {
        return res.status(400).json({ error: 'La imagen debe ser un archivo válido o una URL https' });
      }
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    const imageUrl = imagePayload
      ? await saveClubPost(clubId, imagePayload.buffer, imagePayload.ext, connection)
      : externalImageUrl;

    const [result] = await connection.query(
      'INSERT INTO club_posts (club_id, user_id, content, image_url) VALUES (?, ?, ?, ?)',
      [clubId, req.user.id, rawContent, imageUrl]
    );

    const created = await fetchClubPostRow(result.insertId, clubId, connection);
    if (!created) {
      await connection.rollback();
      return res.status(500).json({ error: 'No se pudo obtener la publicación creada' });
    }
    const [postWithReactions] = await attachPostReactions(
      [mapClubContent(created, req.user.id, access)],
      req.user.id,
      connection
    );
    await connection.commit();

    const clubName = access.club_name || 'tu club';
    await notifyClubMembers({
      clubId,
      actorId: req.user.id,
      actorName: actorUsername(req),
      type: 'club_post',
      titleKey: 'notifications.clubPost.title',
      bodyKey: 'notifications.clubPost.body',
      params: { actor: actorUsername(req), club: clubName, preview: (rawContent || 'Imagen').slice(0, 180) },
      link: `?view=clubs&club=${clubId}`
    });
    res.status(201).json(postWithReactions);
  } catch (error) {
    if (connection) await connection.rollback().catch(() => {});
    logger.error('❌ Error creando publicación del club:', error);
    return sendDbErrorOr500(res, error);
  } finally {
    if (connection) connection.release();
  }
};

exports.deleteClubPost = async (req, res) => {
  try {
    const clubId = parseId(req.params.id);
    const postId = parseId(req.params.postId);
    if (clubId === null || postId === null) {
      return res.status(400).json({ error: 'Publicación inválida' });
    }

    const access = await fetchClubAccess(clubId, req.user.id);
    if (!access) return res.status(404).json({ error: 'Club no encontrado' });
    if (!access.isMember) {
      return res.status(403).json({ error: 'Tenés que ser miembro del club' });
    }

    const [rows] = await db.query(
      'SELECT id, user_id, image_url FROM club_posts WHERE id = ? AND club_id = ? LIMIT 1',
      [postId, clubId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Publicación no encontrada' });
    }
    if (!canDeleteClubContent(rows[0], req.user.id, access)) {
      return res.status(403).json({ error: 'Solo el autor o el dueño pueden eliminar la publicación' });
    }

    await db.query('DELETE FROM club_posts WHERE id = ? AND club_id = ?', [postId, clubId]);
    deleteLocalClubPostImageUrl(rows[0].image_url);
    res.json({ message: 'Publicación eliminada' });
  } catch (error) {
    logger.error('❌ Error eliminando publicación del club:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.setClubPostReaction = async (req, res) => {
  try {
    const reaction = normalizeReaction(req.body?.reaction);
    if (!reaction) {
      return res.status(400).json({ error: 'Reacción inválida' });
    }

    const target = await resolveClubPostForReaction(req, res);
    if (!target) return;

    await db.query(
      `INSERT INTO club_post_reactions (post_id, user_id, reaction_type)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE
         reaction_type = VALUES(reaction_type),
         updated_at = CURRENT_TIMESTAMP`,
      [target.postId, req.user.id, reaction]
    );
    const summary = await fetchPostReactions(target.postId, req.user.id);
    res.json({ post_id: target.postId, ...summary });
  } catch (error) {
    logger.error('❌ Error guardando reacción de publicación:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.deleteClubPostReaction = async (req, res) => {
  try {
    const target = await resolveClubPostForReaction(req, res);
    if (!target) return;

    await db.query(
      'DELETE FROM club_post_reactions WHERE post_id = ? AND user_id = ?',
      [target.postId, req.user.id]
    );
    const summary = await fetchPostReactions(target.postId, req.user.id);
    res.json({ post_id: target.postId, ...summary });
  } catch (error) {
    logger.error('❌ Error eliminando reacción de publicación:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.getClubMessages = async (req, res) => {
  try {
    const clubId = parseId(req.params.id);
    if (clubId === null) {
      return res.status(400).json({ error: 'Club inválido' });
    }

    const access = await fetchClubAccess(clubId, req.user.id);
    if (!access) return res.status(404).json({ error: 'Club no encontrado' });
    if (!access.isMember) {
      return res.status(403).json({ error: 'Tenés que unirte al club para ver el chat' });
    }

    const query = req.query || {};
    const limitRaw = toInteger(query.limit);
    const limit = limitRaw !== null && limitRaw > 0 && limitRaw <= 50 ? limitRaw : 50;
    const before = toInteger(query.before);

    const params = [clubId];
    let sql = `SELECT m.id, m.club_id, m.user_id, m.content, m.created_at,
            u.username, pr.avatar_url
     FROM club_messages m
     JOIN usuarios u ON u.id = m.user_id
     LEFT JOIN user_profiles pr ON pr.user_id = m.user_id
     WHERE m.club_id = ?`;

    if (before !== null && before > 0) {
      sql += ' AND m.id < ?';
      params.push(before);
    }

    sql += ` ORDER BY m.id DESC LIMIT ${limit + 1}`;
    const [rows] = await db.query(sql, params);

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? page[page.length - 1].id : null;

    res.json({
      messages: page.reverse().map((row) => mapClubContent(row, req.user.id, access)),
      hasMore,
      nextCursor
    });
  } catch (error) {
    logger.error('❌ Error obteniendo chat del club:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.createClubMessage = async (req, res) => {
  try {
    const clubId = parseId(req.params.id);
    if (clubId === null) {
      return res.status(400).json({ error: 'Club inválido' });
    }

    const validation = normalizeClubText(req.body?.content, 500);
    if (validation.error) return res.status(400).json({ error: validation.error });

    const access = await fetchClubAccess(clubId, req.user.id);
    if (!access) return res.status(404).json({ error: 'Club no encontrado' });
    if (!access.isMember) {
      return res.status(403).json({ error: 'Tenés que unirte al club para participar del chat' });
    }

    const [result] = await db.query(
      'INSERT INTO club_messages (club_id, user_id, content) VALUES (?, ?, ?)',
      [clubId, req.user.id, validation.content]
    );
    const created = await fetchClubMessageRow(result.insertId, clubId);
    if (!created) {
      return res.status(500).json({ error: 'No se pudo obtener el mensaje creado' });
    }
    const clubName = access.club_name || 'tu club';
    await notifyClubMembers({
      clubId,
      actorId: req.user.id,
      actorName: actorUsername(req),
      type: 'club_chat',
      titleKey: 'notifications.clubMessage.title',
      bodyKey: 'notifications.clubMessage.body',
      params: { actor: actorUsername(req), club: clubName, preview: validation.content.slice(0, 180) },
      link: `?view=clubs&club=${clubId}`
    });
    res.status(201).json(mapClubContent(created, req.user.id, access));
  } catch (error) {
    logger.error('❌ Error enviando mensaje del club:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.deleteClubMessage = async (req, res) => {
  try {
    const clubId = parseId(req.params.id);
    const messageId = parseId(req.params.messageId);
    if (clubId === null || messageId === null) {
      return res.status(400).json({ error: 'Mensaje inválido' });
    }

    const access = await fetchClubAccess(clubId, req.user.id);
    if (!access) return res.status(404).json({ error: 'Club no encontrado' });
    if (!access.isMember) {
      return res.status(403).json({ error: 'Tenés que ser miembro del club' });
    }

    const [rows] = await db.query(
      'SELECT id, user_id FROM club_messages WHERE id = ? AND club_id = ? LIMIT 1',
      [messageId, clubId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Mensaje no encontrado' });
    }
    if (!canDeleteClubContent(rows[0], req.user.id, access)) {
      return res.status(403).json({ error: 'Solo el autor o el dueño pueden eliminar el mensaje' });
    }

    await db.query('DELETE FROM club_messages WHERE id = ? AND club_id = ?', [messageId, clubId]);
    res.json({ message: 'Mensaje eliminado' });
  } catch (error) {
    logger.error('❌ Error eliminando mensaje del club:', error);
    return sendDbErrorOr500(res, error);
  }
};

// ============================================
// CHAT PRIVADO ENTRE AMIGOS (mensajes directos)
// ============================================

async function areFriends(userId, otherId) {
  const [rows] = await db.query(
    `SELECT id FROM friendships
     WHERE status = 'accepted'
       AND ((requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?))
     LIMIT 1`,
    [userId, otherId, otherId, userId]
  );
  return rows.length > 0;
}

function mapDirectMessage(row, userId) {
  return {
    id: Number(row.id),
    sender_id: Number(row.sender_id),
    recipient_id: Number(row.recipient_id),
    content: row.content,
    read_at: row.read_at || null,
    created_at: row.created_at,
    mine: Number(row.sender_id) === Number(userId)
  };
}

exports.getDirectThreads = async (req, res) => {
  try {
    const userId = req.user.id;
    const [rows] = await db.query(
      `SELECT t.friend_id, u.username, p.avatar_url,
              m.content AS last_content, m.created_at AS last_created_at, m.sender_id AS last_sender_id,
              (SELECT COUNT(*) FROM direct_messages dm
                WHERE dm.sender_id = t.friend_id AND dm.recipient_id = ? AND dm.read_at IS NULL) AS unread
       FROM (
         SELECT IF(sender_id = ?, recipient_id, sender_id) AS friend_id, MAX(id) AS max_id
         FROM direct_messages
         WHERE sender_id = ? OR recipient_id = ?
         GROUP BY friend_id
       ) t
       JOIN usuarios u ON u.id = t.friend_id
       LEFT JOIN user_profiles p ON p.user_id = t.friend_id
       JOIN direct_messages m ON m.id = t.max_id
       ORDER BY m.id DESC
       LIMIT 50`,
      [userId, userId, userId, userId]
    );

    res.json({
      threads: rows.map((row) => ({
        friend_id: Number(row.friend_id),
        username: row.username,
        avatar_url: row.avatar_url,
        last_content: row.last_content,
        last_created_at: row.last_created_at,
        last_from_me: Number(row.last_sender_id) === Number(userId),
        unread: Number(row.unread)
      }))
    });
  } catch (error) {
    logger.error('❌ Error obteniendo conversaciones:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.getDirectMessages = async (req, res) => {
  try {
    const userId = req.user.id;
    const friendId = parseId(req.params.friendId);
    if (friendId === null || friendId === userId) {
      return res.status(400).json({ error: 'Usuario inválido' });
    }
    if (!(await areFriends(userId, friendId))) {
      return res.status(403).json({ error: 'Solo podés chatear con tus amigos' });
    }

    const beforeRaw = toInteger(req.query.before);
    const before = beforeRaw !== null && beforeRaw > 0 ? beforeRaw : null;
    const limitRaw = toInteger(req.query.limit);
    const limit = limitRaw !== null && limitRaw > 0 && limitRaw <= 100 ? limitRaw : 50;

    const params = [userId, friendId, friendId, userId];
    let sql = `SELECT id, sender_id, recipient_id, content, read_at, created_at
               FROM direct_messages
               WHERE ((sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?))`;
    if (before) {
      sql += ' AND id < ?';
      params.push(before);
    }
    sql += ` ORDER BY id DESC LIMIT ${limit + 1}`;

    const [rows] = await db.query(sql, params);
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? Number(page[page.length - 1].id) : null;

    // Al abrir la conversación, marcar como leídos los mensajes recibidos.
    await db.query(
      `UPDATE direct_messages SET read_at = CURRENT_TIMESTAMP
       WHERE sender_id = ? AND recipient_id = ? AND read_at IS NULL`,
      [friendId, userId]
    );

    // Coherencia de la campanita: la notificación privada de ese remitente
    // pasa a leída al abrir la conversación. Best-effort: no debe impedir
    // abrir el chat si falla.
    try {
      await db.query(
        `UPDATE notifications SET read_at = CURRENT_TIMESTAMP
         WHERE user_id = ? AND actor_id = ? AND type = 'direct_message' AND read_at IS NULL`,
        [userId, friendId]
      );
    } catch (notifError) {
      logger.warn('⚠️ No se pudieron marcar las notificaciones privadas como leídas:', notifError.message);
    }

    res.json({
      messages: page.reverse().map((row) => mapDirectMessage(row, userId)),
      hasMore,
      nextCursor
    });
  } catch (error) {
    logger.error('❌ Error obteniendo mensajes directos:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.createDirectMessage = async (req, res) => {
  try {
    const userId = req.user.id;
    const friendId = parseId(req.params.friendId);
    if (friendId === null || friendId === userId) {
      return res.status(400).json({ error: 'Usuario inválido' });
    }
    if (!(await areFriends(userId, friendId))) {
      return res.status(403).json({ error: 'Solo podés chatear con tus amigos' });
    }

    const validation = normalizeClubText(req.body?.content, 1000);
    if (validation.error) return res.status(400).json({ error: validation.error });

    const [result] = await db.query(
      'INSERT INTO direct_messages (sender_id, recipient_id, content) VALUES (?, ?, ?)',
      [userId, friendId, validation.content]
    );
    const [rows] = await db.query(
      `SELECT id, sender_id, recipient_id, content, read_at, created_at
       FROM direct_messages WHERE id = ? LIMIT 1`,
      [result.insertId]
    );

    await notifySafely({
      userId: friendId,
      actorId: userId,
      type: 'direct_message',
      titleKey: 'notifications.directMessage.title',
      params: { actor: actorUsername(req) },
      body: validation.content.slice(0, 180),
      link: `?social=friends&chat=${userId}`,
      group: true
    }, 'mensaje directo');

    res.status(201).json(mapDirectMessage(rows[0], userId));
  } catch (error) {
    logger.error('❌ Error enviando mensaje directo:', error);
    return sendDbErrorOr500(res, error);
  }
};

// ============================================
// VER EN CONJUNTO (watch party)
// ============================================

const WATCH_PARTY_SELECT = `
  SELECT wp.id, wp.host_id, wp.guest_id, wp.anime_id, wp.episode, wp.position, wp.status,
         wp.created_at, wp.updated_at,
         a.nombre AS anime_nombre, a.imagen_url AS anime_imagen,
         hu.username AS host_username, gu.username AS guest_username,
         hp.avatar_url AS host_avatar, gp.avatar_url AS guest_avatar
  FROM watch_parties wp
  JOIN animes a ON a.id = wp.anime_id
  JOIN usuarios hu ON hu.id = wp.host_id
  JOIN usuarios gu ON gu.id = wp.guest_id
  LEFT JOIN user_profiles hp ON hp.user_id = wp.host_id
  LEFT JOIN user_profiles gp ON gp.user_id = wp.guest_id`;

async function fetchWatchPartyRow(partyId) {
  const [rows] = await db.query(`${WATCH_PARTY_SELECT} WHERE wp.id = ? LIMIT 1`, [partyId]);
  return rows[0] || null;
}

function userInParty(row, userId) {
  return Number(row.host_id) === Number(userId) || Number(row.guest_id) === Number(userId);
}

function mapWatchParty(row, userId) {
  const hostId = Number(row.host_id);
  return {
    id: Number(row.id),
    host_id: hostId,
    guest_id: Number(row.guest_id),
    anime_id: Number(row.anime_id),
    anime: { id: Number(row.anime_id), nombre: row.anime_nombre, imagen_url: row.anime_imagen },
    episode: Number(row.episode),
    position: Number(row.position),
    status: row.status,
    created_at: row.created_at,
    updated_at: row.updated_at,
    is_host: hostId === Number(userId),
    participants: [
      { id: hostId, username: row.host_username, avatar_url: row.host_avatar, role: 'host' },
      { id: Number(row.guest_id), username: row.guest_username, avatar_url: row.guest_avatar, role: 'guest' }
    ]
  };
}

exports.getWatchParties = async (req, res) => {
  try {
    const userId = req.user.id;
    const [rows] = await db.query(
      `${WATCH_PARTY_SELECT}
       WHERE wp.status = 'active' AND (wp.host_id = ? OR wp.guest_id = ?)
       ORDER BY wp.updated_at DESC
       LIMIT 50`,
      [userId, userId]
    );
    res.json({ parties: rows.map((row) => mapWatchParty(row, userId)) });
  } catch (error) {
    logger.error('❌ Error listando watch parties:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.createWatchParty = async (req, res) => {
  try {
    const userId = req.user.id;
    const friendId = parseId(req.body?.friend_id);
    const animeId = parseId(req.body?.anime_id);

    if (friendId === null || friendId === userId) {
      return res.status(400).json({ error: 'Amigo inválido' });
    }
    if (animeId === null) {
      return res.status(400).json({ error: 'Anime inválido' });
    }
    if (!(await areFriends(userId, friendId))) {
      return res.status(403).json({ error: 'Solo podés ver en conjunto con tus amigos' });
    }

    const [animeRows] = await db.query(
      'SELECT id, nombre FROM animes WHERE id = ? AND user_id = ? LIMIT 1',
      [animeId, userId]
    );
    if (animeRows.length === 0) {
      return res.status(404).json({ error: 'Ese anime no está en tu lista' });
    }

    // Reutiliza una sesión activa con el mismo amigo y anime.
    const [existing] = await db.query(
      `SELECT id FROM watch_parties
       WHERE status = 'active' AND anime_id = ?
         AND ((host_id = ? AND guest_id = ?) OR (host_id = ? AND guest_id = ?))
       LIMIT 1`,
      [animeId, userId, friendId, friendId, userId]
    );

    let partyId;
    if (existing.length > 0) {
      partyId = existing[0].id;
    } else {
      const [result] = await db.query(
        `INSERT INTO watch_parties (host_id, guest_id, anime_id, episode) VALUES (?, ?, ?, 1)`,
        [userId, friendId, animeId]
      );
      partyId = result.insertId;
      await notifySafely({
        userId: friendId,
        actorId: userId,
        type: 'watch_party_invite',
        titleKey: 'notifications.watchPartyInvite.title',
        bodyKey: 'notifications.watchPartyInvite.body',
        params: { actor: actorUsername(req), anime: animeRows[0].nombre },
        link: `?social=watch-party&party=${partyId}`
      }, 'invitar a watch party');
    }

    const row = await fetchWatchPartyRow(partyId);
    res.status(201).json(mapWatchParty(row, userId));
  } catch (error) {
    logger.error('❌ Error creando watch party:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.getWatchParty = async (req, res) => {
  try {
    const partyId = parseId(req.params.id);
    if (partyId === null) return res.status(400).json({ error: 'Sesión inválida' });

    const row = await fetchWatchPartyRow(partyId);
    if (!row) return res.status(404).json({ error: 'Sesión no encontrada' });
    if (!userInParty(row, req.user.id)) {
      return res.status(403).json({ error: 'No participás de esta sesión' });
    }
    res.json(mapWatchParty(row, req.user.id));
  } catch (error) {
    logger.error('❌ Error obteniendo watch party:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.updateWatchParty = async (req, res) => {
  try {
    const userId = req.user.id;
    const partyId = parseId(req.params.id);
    if (partyId === null) return res.status(400).json({ error: 'Sesión inválida' });

    const row = await fetchWatchPartyRow(partyId);
    if (!row) return res.status(404).json({ error: 'Sesión no encontrada' });
    if (!userInParty(row, userId)) {
      return res.status(403).json({ error: 'No participás de esta sesión' });
    }
    if (row.status !== 'active') {
      return res.status(409).json({ error: 'La sesión ya terminó' });
    }

    const updates = {};
    if (req.body?.episode !== undefined) {
      const episode = toInteger(req.body.episode);
      if (episode === null || episode < 1) {
        return res.status(400).json({ error: 'Episodio inválido' });
      }
      updates.episode = episode;
    }
    if (req.body?.position !== undefined) {
      const position = toInteger(req.body.position);
      if (position === null || position < 0) {
        return res.status(400).json({ error: 'Posición inválida' });
      }
      updates.position = position;
    }
    if (req.body?.status !== undefined) {
      if (req.body.status !== 'active' && req.body.status !== 'ended') {
        return res.status(400).json({ error: 'Estado inválido' });
      }
      updates.status = req.body.status;
    }

    const columns = Object.keys(updates);
    if (columns.length === 0) {
      return res.status(400).json({ error: 'No hay cambios para aplicar' });
    }

    const setClauses = columns.map((column) => `${column} = ?`);
    setClauses.push('updated_at = CURRENT_TIMESTAMP');
    await db.query(
      `UPDATE watch_parties SET ${setClauses.join(', ')} WHERE id = ?`,
      [...columns.map((column) => updates[column]), partyId]
    );

    const updated = await fetchWatchPartyRow(partyId);
    res.json(mapWatchParty(updated, userId));
  } catch (error) {
    logger.error('❌ Error actualizando watch party:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.leaveWatchParty = async (req, res) => {
  try {
    const userId = req.user.id;
    const partyId = parseId(req.params.id);
    if (partyId === null) return res.status(400).json({ error: 'Sesión inválida' });

    const row = await fetchWatchPartyRow(partyId);
    if (!row) return res.status(404).json({ error: 'Sesión no encontrada' });
    if (!userInParty(row, userId)) {
      return res.status(403).json({ error: 'No participás de esta sesión' });
    }

    await db.query(
      `UPDATE watch_parties SET status = 'ended', updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [partyId]
    );
    res.json({ message: 'Sesión finalizada', status: 'ended' });
  } catch (error) {
    logger.error('❌ Error saliendo de la watch party:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.getWatchPartyMessages = async (req, res) => {
  try {
    const userId = req.user.id;
    const partyId = parseId(req.params.id);
    if (partyId === null) return res.status(400).json({ error: 'Sesión inválida' });

    const row = await fetchWatchPartyRow(partyId);
    if (!row) return res.status(404).json({ error: 'Sesión no encontrada' });
    if (!userInParty(row, userId)) {
      return res.status(403).json({ error: 'No participás de esta sesión' });
    }

    const [rows] = await db.query(
      `SELECT m.id, m.party_id, m.user_id, m.content, m.created_at, u.username, pr.avatar_url
       FROM watch_party_messages m
       JOIN usuarios u ON u.id = m.user_id
       LEFT JOIN user_profiles pr ON pr.user_id = m.user_id
       WHERE m.party_id = ?
       ORDER BY m.id DESC
       LIMIT 100`,
      [partyId]
    );

    res.json({
      messages: rows.reverse().map((message) => ({
        ...message,
        user_id: Number(message.user_id),
        mine: Number(message.user_id) === Number(userId)
      }))
    });
  } catch (error) {
    logger.error('❌ Error obteniendo chat de la watch party:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.createWatchPartyMessage = async (req, res) => {
  try {
    const userId = req.user.id;
    const partyId = parseId(req.params.id);
    if (partyId === null) return res.status(400).json({ error: 'Sesión inválida' });

    const validation = normalizeClubText(req.body?.content, 500);
    if (validation.error) return res.status(400).json({ error: validation.error });

    const row = await fetchWatchPartyRow(partyId);
    if (!row) return res.status(404).json({ error: 'Sesión no encontrada' });
    if (!userInParty(row, userId)) {
      return res.status(403).json({ error: 'No participás de esta sesión' });
    }
    if (row.status !== 'active') {
      return res.status(409).json({ error: 'La sesión ya terminó' });
    }

    const [result] = await db.query(
      'INSERT INTO watch_party_messages (party_id, user_id, content) VALUES (?, ?, ?)',
      [partyId, userId, validation.content]
    );
    const [created] = await db.query(
      `SELECT m.id, m.party_id, m.user_id, m.content, m.created_at, u.username, pr.avatar_url
       FROM watch_party_messages m
       JOIN usuarios u ON u.id = m.user_id
       LEFT JOIN user_profiles pr ON pr.user_id = m.user_id
       WHERE m.id = ? LIMIT 1`,
      [result.insertId]
    );

    const otherId = Number(row.host_id) === Number(userId) ? Number(row.guest_id) : Number(row.host_id);
    await notifySafely({
      userId: otherId,
      actorId: userId,
      type: 'watch_party_message',
      titleKey: 'notifications.watchPartyMessage.title',
      bodyKey: 'notifications.watchPartyMessage.body',
      params: { actor: actorUsername(req), anime: row.anime_nombre, preview: validation.content.slice(0, 180) },
      link: `?social=watch-party&party=${partyId}`
    }, 'mensaje de watch party');

    res.status(201).json({
      ...created[0],
      user_id: Number(created[0].user_id),
      mine: true
    });
  } catch (error) {
    logger.error('❌ Error enviando mensaje de la watch party:', error);
    return sendDbErrorOr500(res, error);
  }
};

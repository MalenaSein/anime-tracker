const db = require('../config/database');
const { isNonEmptyString, toInteger } = require('../utils/validation');
const { sendDbErrorOr500 } = require('../utils/dbErrors');
const notificationService = require('../services/notificationService');

const SOCIAL_LINK = '?social=friends';

function actorUsername(req) {
  return req.user?.username || 'Un usuario';
}

async function notifySafely(input, context) {
  try {
    await notificationService.notifyUser(input);
  } catch (error) {
    console.warn(`⚠️ No se pudo crear la notificación (${context}):`, error.message);
  }
}

function parseId(value) {
  return toInteger(value);
}

async function notifyClubMembers({ clubId, actorId, actorName, type, title, body, link }) {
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
        title,
        body,
        link
      }, type);
    }
  } catch (error) {
    console.warn('⚠️ No se pudieron notificar los miembros del club:', error.message);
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
    `SELECT c.id, c.name, c.description, c.owner_id, c.created_at,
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

async function fetchClubPostRow(postId, clubId) {
  const [rows] = await db.query(
    `SELECT p.id, p.club_id, p.user_id, p.content, p.created_at,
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
    if (query.length < 2 || query.length > 50) {
      return res.status(400).json({ error: 'Ingresá al menos 2 caracteres para buscar usuarios' });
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
    console.error('❌ Error buscando usuarios:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.getFriends = async (req, res) => {
  try {
    res.json(await fetchFriendsPayload(req.user.id));
  } catch (error) {
    console.error('❌ Error obteniendo amigos:', error);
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
        title: 'Solicitud de amistad aceptada',
        body: `${actorUsername(req)} aceptó tu solicitud de amistad`,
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
      title: 'Nueva solicitud de amistad',
      body: `${actorUsername(req)} te envió una solicitud de amistad`,
      link: SOCIAL_LINK
    }, 'enviar solicitud');
    res.status(201).json({ status: 'pending', message: 'Solicitud enviada' });
  } catch (error) {
    console.error('❌ Error enviando solicitud de amistad:', error);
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
        title: 'Solicitud de amistad aceptada',
        body: `${actorUsername(req)} aceptó tu solicitud de amistad`,
        link: SOCIAL_LINK
      }, 'aceptar solicitud');
      return res.json({ status: 'accepted' });
    }

    await db.query('DELETE FROM friendships WHERE id = ?', [requestId]);
    res.json({ status: 'rejected' });
  } catch (error) {
    console.error('❌ Error respondiendo solicitud:', error);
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
    console.error('❌ Error eliminando amistad:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.getClubs = async (req, res) => {
  try {
    const userId = req.user.id;
    const requestQuery = req.query || {};
    const query = typeof requestQuery.q === 'string' ? requestQuery.q.trim() : '';
    const limitRaw = toInteger(requestQuery.limit);
    const limit = limitRaw !== null && limitRaw > 0 && limitRaw <= 100 ? limitRaw : 50;
    const offsetRaw = toInteger(requestQuery.offset);
    const offset = offsetRaw !== null && offsetRaw >= 0 ? offsetRaw : 0;
    const params = [userId];

    let sql = `SELECT c.id, c.name, c.description, c.owner_id, c.created_at,
                      u.username AS owner_username,
                      (SELECT COUNT(*) FROM club_members cm WHERE cm.club_id = c.id) AS member_count,
                      EXISTS(SELECT 1 FROM club_members cme WHERE cme.club_id = c.id AND cme.user_id = ?) AS joined
               FROM clubs c
               JOIN usuarios u ON u.id = c.owner_id`;

    if (query) {
      if (query.length > 80) {
        return res.status(400).json({ error: 'Búsqueda demasiada larga' });
      }
      sql += ' WHERE c.name LIKE ? OR c.description LIKE ?';
      params.push(`%${query}%`, `%${query}%`);
    }

    sql += ` ORDER BY joined DESC, member_count DESC, c.created_at DESC LIMIT ${limit + 1} OFFSET ${offset}`;
    const [rows] = await db.query(sql, params);

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;

    res.json({
      clubs: page.map((row) => ({
        ...row,
        member_count: Number(row.member_count),
        joined: Boolean(Number(row.joined))
      })),
      hasMore,
      nextOffset: offset + page.length
    });
  } catch (error) {
    console.error('❌ Error listando clubes:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.createClub = async (req, res) => {
  let connection;
  try {
    const userId = req.user.id;
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';

    if (!isNonEmptyString(name) || name.length < 3 || name.length > 80) {
      return res.status(400).json({ error: 'El nombre del club debe tener entre 3 y 80 caracteres' });
    }
    if (description.length > 300) {
      return res.status(400).json({ error: 'La descripción no puede superar los 300 caracteres' });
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
      'INSERT INTO clubs (name, description, owner_id) VALUES (?, ?, ?)',
      [name, description || null, userId]
    );
    await connection.query(
      `INSERT INTO club_members (club_id, user_id, role) VALUES (?, ?, 'owner')`,
      [result.insertId, userId]
    );
    await connection.commit();

    const club = await fetchClub(result.insertId, userId);
    res.status(201).json(club);
  } catch (error) {
    if (connection) await connection.rollback().catch(() => {});
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Ya existe un club con ese nombre' });
    }
    console.error('❌ Error creando club:', error);
    return sendDbErrorOr500(res, error);
  } finally {
    if (connection) connection.release();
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
    // La lista de miembros solo se expone a quienes pertenecen al club.
    if (!club.joined) {
      return res.json({ ...club, members: [], membersRestricted: true });
    }
    res.json({ ...club, members: await fetchClubMembers(clubId) });
  } catch (error) {
    console.error('❌ Error obteniendo club:', error);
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

    const [rows] = await db.query('SELECT id FROM clubs WHERE id = ?', [clubId]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Club no encontrado' });
    }

    await db.query(
      `INSERT IGNORE INTO club_members (club_id, user_id, role) VALUES (?, ?, 'member')`,
      [clubId, userId]
    );

    const club = await fetchClub(clubId, userId);
    res.json({ ...club, members: await fetchClubMembers(clubId) });
  } catch (error) {
    console.error('❌ Error uniéndose al club:', error);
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
    res.json({ message: 'Saliste del club', joined: false });
  } catch (error) {
    console.error('❌ Error saliendo del club:', error);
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

    const [rows] = await db.query('SELECT owner_id FROM clubs WHERE id = ?', [clubId]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Club no encontrado' });
    }
    if (rows[0].owner_id !== userId) {
      return res.status(403).json({ error: 'Solo el dueño puede eliminar el club' });
    }

    await db.query('DELETE FROM clubs WHERE id = ? AND owner_id = ?', [clubId, userId]);
    res.json({ message: 'Club eliminado' });
  } catch (error) {
    console.error('❌ Error eliminando club:', error);
    return sendDbErrorOr500(res, error);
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

    const [rows] = await db.query(
      `SELECT p.id, p.club_id, p.user_id, p.content, p.created_at,
              u.username, pr.avatar_url
       FROM club_posts p
       JOIN usuarios u ON u.id = p.user_id
       LEFT JOIN user_profiles pr ON pr.user_id = p.user_id
       WHERE p.club_id = ?
       ORDER BY p.id DESC
       LIMIT 100`,
      [clubId]
    );

    res.json({ posts: rows.map((row) => mapClubContent(row, req.user.id, access)) });
  } catch (error) {
    console.error('❌ Error obteniendo publicaciones del club:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.createClubPost = async (req, res) => {
  try {
    const clubId = parseId(req.params.id);
    if (clubId === null) {
      return res.status(400).json({ error: 'Club inválido' });
    }

    const validation = normalizeClubText(req.body?.content, 1000);
    if (validation.error) return res.status(400).json({ error: validation.error });

    const access = await fetchClubAccess(clubId, req.user.id);
    if (!access) return res.status(404).json({ error: 'Club no encontrado' });
    if (!access.isMember) {
      return res.status(403).json({ error: 'Tenés que unirte al club para publicar' });
    }

    const [result] = await db.query(
      'INSERT INTO club_posts (club_id, user_id, content) VALUES (?, ?, ?)',
      [clubId, req.user.id, validation.content]
    );
    const created = await fetchClubPostRow(result.insertId, clubId);
    if (!created) {
      return res.status(500).json({ error: 'No se pudo obtener la publicación creada' });
    }
    const clubName = access.club_name || 'tu club';
    await notifyClubMembers({
      clubId,
      actorId: req.user.id,
      actorName: actorUsername(req),
      type: 'club_post',
      title: `Nueva publicación en ${clubName}`,
      body: `${actorUsername(req)} publicó: ${validation.content.slice(0, 180)}`,
      link: `?view=clubs&club=${clubId}`
    });
    res.status(201).json(mapClubContent(created, req.user.id, access));
  } catch (error) {
    console.error('❌ Error creando publicación del club:', error);
    return sendDbErrorOr500(res, error);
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
      'SELECT id, user_id FROM club_posts WHERE id = ? AND club_id = ? LIMIT 1',
      [postId, clubId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Publicación no encontrada' });
    }
    if (!canDeleteClubContent(rows[0], req.user.id, access)) {
      return res.status(403).json({ error: 'Solo el autor o el dueño pueden eliminar la publicación' });
    }

    await db.query('DELETE FROM club_posts WHERE id = ? AND club_id = ?', [postId, clubId]);
    res.json({ message: 'Publicación eliminada' });
  } catch (error) {
    console.error('❌ Error eliminando publicación del club:', error);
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

    const [rows] = await db.query(
      `SELECT m.id, m.club_id, m.user_id, m.content, m.created_at,
              u.username, pr.avatar_url
       FROM club_messages m
       JOIN usuarios u ON u.id = m.user_id
       LEFT JOIN user_profiles pr ON pr.user_id = m.user_id
       WHERE m.club_id = ?
       ORDER BY m.id DESC
       LIMIT 100`,
      [clubId]
    );

    res.json({
      messages: rows.reverse().map((row) => mapClubContent(row, req.user.id, access))
    });
  } catch (error) {
    console.error('❌ Error obteniendo chat del club:', error);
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
      title: `Nuevo mensaje en ${clubName}`,
      body: `${actorUsername(req)} escribió: ${validation.content.slice(0, 180)}`,
      link: `?view=clubs&club=${clubId}`
    });
    res.status(201).json(mapClubContent(created, req.user.id, access));
  } catch (error) {
    console.error('❌ Error enviando mensaje del club:', error);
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
    console.error('❌ Error eliminando mensaje del club:', error);
    return sendDbErrorOr500(res, error);
  }
};

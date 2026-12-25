const db = require('../config/database');
const { toInteger, isNonEmptyString } = require('../utils/validation');
const { sendDbErrorOr500 } = require('../utils/dbErrors');
const logger = require('../utils/logger');

const MAX_LISTS_PER_USER = 50;
const MAX_LIST_ITEMS = 500;
const MAX_LIST_NAME = 60;

function normalizeName(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_LIST_NAME) return null;
  return trimmed;
}

async function fetchListHeader(userId, listId) {
  const [rows] = await db.query(
    `SELECT l.id, l.nombre, l.created_at, l.updated_at,
            (SELECT COUNT(*) FROM anime_list_items li WHERE li.list_id = l.id) AS item_count
     FROM anime_lists l
     WHERE l.id = ? AND l.user_id = ?`,
    [listId, userId]
  );
  return rows[0] || null;
}

async function fetchListItems(userId, listId) {
  const [rows] = await db.query(
    `SELECT a.id, a.nombre, a.imagen_url, a.tipo, a.estado,
            a.capitulos_vistos, a.calificacion, a.generos, li.added_at
     FROM anime_list_items li
     JOIN animes a ON a.id = li.anime_id AND a.user_id = ?
     WHERE li.list_id = ?
     ORDER BY li.id DESC`,
    [userId, listId]
  );
  return rows;
}

async function buildList(userId, listId) {
  const header = await fetchListHeader(userId, listId);
  if (!header) return null;
  return { ...header, animes: await fetchListItems(userId, listId) };
}

exports.getLists = async (req, res) => {
  try {
    const [lists] = await db.query(
      `SELECT l.id, l.nombre, l.created_at,
              (SELECT COUNT(*) FROM anime_list_items li WHERE li.list_id = l.id) AS item_count
       FROM anime_lists l
       WHERE l.user_id = ?
       ORDER BY l.created_at ASC, l.id ASC`,
      [req.user.id]
    );
    res.json(lists);
  } catch (error) {
    logger.error('❌ Error listando listas del usuario:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.createList = async (req, res) => {
  try {
    const nombre = normalizeName(req.body?.nombre ?? req.body?.name);
    if (!nombre) {
      return res.status(400).json({ error: `El nombre es obligatorio (máximo ${MAX_LIST_NAME} caracteres)` });
    }

    const [countRows] = await db.query(
      'SELECT COUNT(*) AS total FROM anime_lists WHERE user_id = ?',
      [req.user.id]
    );
    if (countRows[0].total >= MAX_LISTS_PER_USER) {
      return res.status(409).json({ error: `Alcanzaste el máximo de ${MAX_LISTS_PER_USER} listas` });
    }

    let insertId;
    try {
      const [result] = await db.query(
        'INSERT INTO anime_lists (user_id, nombre) VALUES (?, ?)',
        [req.user.id, nombre]
      );
      insertId = result.insertId;
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({ error: 'Ya tenés una lista con ese nombre' });
      }
      throw error;
    }

    res.status(201).json(await buildList(req.user.id, insertId));
  } catch (error) {
    logger.error('❌ Error creando lista:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.updateList = async (req, res) => {
  try {
    const listId = toInteger(req.params.id);
    if (listId === null || listId < 1) {
      return res.status(400).json({ error: 'ID de lista inválido' });
    }
    const nombre = normalizeName(req.body?.nombre ?? req.body?.name);
    if (!nombre) {
      return res.status(400).json({ error: `El nombre es obligatorio (máximo ${MAX_LIST_NAME} caracteres)` });
    }

    try {
      const [result] = await db.query(
        'UPDATE anime_lists SET nombre = ? WHERE id = ? AND user_id = ?',
        [nombre, listId, req.user.id]
      );
      if (result.affectedRows === 0) {
        return res.status(404).json({ error: 'Lista no encontrada' });
      }
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({ error: 'Ya tenés una lista con ese nombre' });
      }
      throw error;
    }

    res.json(await buildList(req.user.id, listId));
  } catch (error) {
    logger.error('❌ Error actualizando lista:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.deleteList = async (req, res) => {
  try {
    const listId = toInteger(req.params.id);
    if (listId === null || listId < 1) {
      return res.status(400).json({ error: 'ID de lista inválido' });
    }

    const [result] = await db.query(
      'DELETE FROM anime_lists WHERE id = ? AND user_id = ?',
      [listId, req.user.id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Lista no encontrada' });
    }

    res.json({ message: 'Lista eliminada' });
  } catch (error) {
    logger.error('❌ Error eliminando lista:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.getList = async (req, res) => {
  try {
    const listId = toInteger(req.params.id);
    if (listId === null || listId < 1) {
      return res.status(400).json({ error: 'ID de lista inválido' });
    }

    const list = await buildList(req.user.id, listId);
    if (!list) {
      return res.status(404).json({ error: 'Lista no encontrada' });
    }

    res.json(list);
  } catch (error) {
    logger.error('❌ Error obteniendo lista:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.addItem = async (req, res) => {
  try {
    const listId = toInteger(req.params.id);
    if (listId === null || listId < 1) {
      return res.status(400).json({ error: 'ID de lista inválido' });
    }
    const animeId = toInteger(req.body?.anime_id);
    if (animeId === null || animeId < 1) {
      return res.status(400).json({ error: 'Anime inválido' });
    }

    if (!(await fetchListHeader(req.user.id, listId))) {
      return res.status(404).json({ error: 'Lista no encontrada' });
    }

    const [owned] = await db.query(
      'SELECT id FROM animes WHERE id = ? AND user_id = ?',
      [animeId, req.user.id]
    );
    if (owned.length === 0) {
      return res.status(404).json({ error: 'El anime no está en tu lista' });
    }

    const [countRows] = await db.query(
      'SELECT COUNT(*) AS total FROM anime_list_items WHERE list_id = ?',
      [listId]
    );
    if (countRows[0].total >= MAX_LIST_ITEMS) {
      return res.status(409).json({ error: `La lista alcanzó el máximo de ${MAX_LIST_ITEMS} animes` });
    }

    try {
      await db.query(
        'INSERT INTO anime_list_items (list_id, anime_id) VALUES (?, ?)',
        [listId, animeId]
      );
    } catch (error) {
      if (error.code !== 'ER_DUP_ENTRY') throw error;
    }

    res.json(await buildList(req.user.id, listId));
  } catch (error) {
    logger.error('❌ Error agregando anime a la lista:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.removeItem = async (req, res) => {
  try {
    const listId = toInteger(req.params.id);
    const animeId = toInteger(req.params.animeId);
    if (listId === null || listId < 1 || animeId === null || animeId < 1) {
      return res.status(400).json({ error: 'Parámetros inválidos' });
    }

    if (!(await fetchListHeader(req.user.id, listId))) {
      return res.status(404).json({ error: 'Lista no encontrada' });
    }

    await db.query(
      'DELETE FROM anime_list_items WHERE list_id = ? AND anime_id = ?',
      [listId, animeId]
    );

    res.json(await buildList(req.user.id, listId));
  } catch (error) {
    logger.error('❌ Error quitando anime de la lista:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.MAX_LISTS_PER_USER = MAX_LISTS_PER_USER;
exports.MAX_LIST_ITEMS = MAX_LIST_ITEMS;
exports.MAX_LIST_NAME = MAX_LIST_NAME;

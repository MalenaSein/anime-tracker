export function parseList(raw) {
  const text = (raw || '').trim();
  if (!text) throw new Error('Pegá una lista o seleccioná un archivo JSON/TSV');

  if (text.startsWith('[') || text.startsWith('{')) {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (error) {
      throw new Error('El JSON no es válido');
    }
    const list = Array.isArray(parsed) ? parsed : parsed.animes;
    if (!Array.isArray(list) || list.length === 0) {
      throw new Error('El JSON debe ser un array o tener la propiedad "animes"');
    }
    return list;
  }

  const list = text
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line, lineIndex) => parseTsvLine(line, lineIndex));

  if (list.length === 0) throw new Error('No se encontraron animes en la lista');
  return list;
}

function parseTsvLine(line, lineIndex) {
  const columns = line.split('\t').map((column) => column.trim());
  if (/^\d+$/.test(columns[0])) columns.shift();

  if (columns.length < 4) {
    throw new Error(
      `Línea ${lineIndex + 1}: debe tener nombre, tipo, estado, rating y capítulos separados por tabs`
    );
  }

  const [nombre, tipo, estado, rating, capitulos] = columns;
  if (!nombre) {
    throw new Error(`Línea ${lineIndex + 1}: el nombre es obligatorio`);
  }

  const ratingRaw = (rating || '').trim();
  let calificacion = null;

  if (ratingRaw) {
    const stars = (ratingRaw.match(/⭐/g) || []).length;
    if (stars > 0) {
      if (stars > 5) {
        throw new Error(`Línea ${lineIndex + 1}: la calificación debe ser de 1 a 5`);
      }
      calificacion = stars;
    } else {
      const numeric = Number(ratingRaw);
      if (!Number.isInteger(numeric) || numeric < 0 || numeric > 5) {
        throw new Error(`Línea ${lineIndex + 1}: calificación inválida "${ratingRaw}"`);
      }
      calificacion = numeric;
    }
  }

  const capitulosRaw = (capitulos || '').trim();
  const capitulosVistos = capitulosRaw === '' ? 0 : Number(capitulosRaw);
  if (!Number.isInteger(capitulosVistos) || capitulosVistos < 0) {
    throw new Error(`Línea ${lineIndex + 1}: capítulos inválidos "${capitulosRaw}"`);
  }

  return {
    nombre,
    tipo,
    estado,
    calificacion,
    capitulos_vistos: capitulosVistos
  };
}

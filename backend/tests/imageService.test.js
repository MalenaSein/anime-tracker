const test = require('node:test');
const assert = require('node:assert/strict');

const fetchPath = require.resolve('node-fetch');
const originalFetchCache = require.cache[fetchPath];

let fetchHandler = async () => {
  throw new Error('fetchHandler no configurado');
};
const fetchCalls = [];

require.cache[fetchPath] = {
  id: fetchPath,
  filename: fetchPath,
  loaded: true,
  exports: async (url, options) => {
    fetchCalls.push({ url, options });
    return fetchHandler(url, options);
  }
};

const imageService = require('../services/imageService');

function jsonResponse(status, body = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => null },
    json: async () => body,
    text: async () => JSON.stringify(body)
  };
}

test.after(() => {
  if (originalFetchCache) require.cache[fetchPath] = originalFetchCache;
  else delete require.cache[fetchPath];
});

test.beforeEach(() => {
  fetchCalls.length = 0;
});

test('reintenta AniList ante 429 y devuelve los datos cuando se recupera', async () => {
  let aniListAttempts = 0;
  fetchHandler = async (url, options) => {
    if (url.includes('anilist')) {
      aniListAttempts += 1;
      if (aniListAttempts === 1) {
        return {
          ...jsonResponse(429),
          headers: { get: (name) => (name === 'retry-after' ? '0' : null) }
        };
      }
      return jsonResponse(200, {
        data: {
          Media: {
            coverImage: { extraLarge: 'https://img.test/naruto.jpg' },
            genres: ['Action'],
            season: 'FALL',
            seasonYear: 2002
          }
        }
      });
    }
    throw new Error(`URL inesperada: ${url} ${JSON.stringify(options)}`);
  };

  const data = await imageService.obtenerDatosAnime('Naruto');

  assert.equal(aniListAttempts, 2);
  assert.equal(data.imagen_url, 'https://img.test/naruto.jpg');
  assert.equal(data.generos, 'Action');
  assert.equal(data.season, 'FALL');
  assert.equal(data.season_year, 2002);
});

test('usa Kitsu como fallback cuando AniList no encuentra el título', async () => {
  fetchHandler = async (url) => {
    if (url.includes('anilist')) return jsonResponse(404, { errors: [{ message: 'Not Found' }] });
    return jsonResponse(200, {
      data: [
        {
          id: '1',
          attributes: {
            canonicalTitle: 'Fruits Basket (2019)',
            startDate: '2019-04-06',
            posterImage: { large: 'https://img.test/fruits.jpg' }
          }
        }
      ],
      included: [
        { type: 'categories', attributes: { title: 'Shoujo' } },
        { type: 'categories', attributes: { title: 'Romance' } }
      ]
    });
  };

  const data = await imageService.obtenerDatosAnime('Fruitsbasket');

  assert.equal(data.imagen_url, 'https://img.test/fruits.jpg');
  assert.equal(data.generos, 'Shoujo, Romance');
  assert.equal(data.season, 'SPRING');
  assert.equal(data.season_year, 2019);
  const kitsuCall = fetchCalls.find((call) => call.url.includes('kitsu'));
  assert.equal(kitsuCall.options.headers['User-Agent'].startsWith('anime-tracker/'), true);
  assert.equal(fetchCalls.filter((call) => call.url.includes('jikan')).length, 0);
});

test('marca notFound cuando AniList y Kitsu responden sin resultados', async () => {
  fetchHandler = async (url) => {
    if (url.includes('anilist')) return jsonResponse(404, { errors: [{ message: 'Not Found' }] });
    return jsonResponse(200, { data: [] });
  };

  const data = await imageService.obtenerDatosAnime('Inexistente');

  assert.equal(data.notFound, true);
  assert.equal(fetchCalls.filter((call) => call.url.includes('anilist')).length, 1);
  assert.equal(fetchCalls.filter((call) => call.url.includes('kitsu')).length, 1);
});

test('devuelve null transitorio si ambas APIs siguen en 429 tras los reintentos', async () => {
  fetchHandler = async () => ({
    ...jsonResponse(429),
    headers: { get: (name) => (name === 'retry-after' ? '0' : null) }
  });

  const data = await imageService.obtenerDatosAnime('Saturado');

  assert.equal(data, null);
  assert.equal(fetchCalls.filter((call) => call.url.includes('anilist')).length, 3);
  assert.equal(fetchCalls.filter((call) => call.url.includes('kitsu')).length, 3);
});

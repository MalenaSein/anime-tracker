const test = require('node:test');
const assert = require('node:assert/strict');
const imageService = require('../services/imageService');

// Se reemplaza fetchWithTimeout ANTES de requerir newsService, porque este
// último lo toma por destructuring al importarse.
const calls = [];
let behavior = () => ({ ok: false, status: 500, text: async () => 'error', json: async () => ({}) });

imageService.fetchWithTimeout = async (url) => {
  calls.push(url);
  return behavior(url);
};

const newsService = require('../services/newsService');

const okMedia = (media) => ({
  ok: true,
  status: 200,
  text: async () => '',
  json: async () => ({ data: { Page: { media } } })
});
const notOk = (status) => ({ ok: false, status, text: async () => 'error', json: async () => ({}) });
const media = (id) => ({ id, title: { romaji: `Anime ${id}` }, coverImage: {}, genres: [] });

test.beforeEach(() => {
  calls.length = 0;
});

test('reintenta en AniList y devuelve datos tras un fallo transitorio', async () => {
  let anilistCalls = 0;
  behavior = (url) => {
    if (url.includes('anilist')) {
      anilistCalls += 1;
      return anilistCalls === 1 ? notOk(429) : okMedia([media(1)]);
    }
    return notOk(500);
  };

  const result = await newsService.getAiring(41);

  assert.equal(result.length, 1);
  assert.equal(result[0].titulo, 'Anime 1');
  assert.equal(calls.filter((url) => url.includes('anilist')).length, 2);
});

test('cachea los resultados con datos (no vuelve a consultar)', async () => {
  behavior = (url) => (url.includes('anilist') ? okMedia([media(2)]) : notOk(500));

  const first = await newsService.getAiring(42);
  const callsAfterFirst = calls.length;
  const second = await newsService.getAiring(42);

  assert.equal(first.length, 1);
  assert.equal(second.length, 1);
  assert.equal(calls.length, callsAfterFirst);
});

test('no cachea resultados vacíos: reintenta en la próxima carga', async () => {
  behavior = () => notOk(429);

  const first = await newsService.getAiring(43);
  const callsAfterFirst = calls.length;
  const second = await newsService.getAiring(43);

  assert.equal(first.length, 0);
  assert.equal(second.length, 0);
  assert.ok(calls.length > callsAfterFirst, 'la segunda carga debe volver a consultar');
});

test('descarta contenido adulto (isAdult o género Hentai)', async () => {
  behavior = (url) => (url.includes('anilist')
    ? okMedia([
      { ...media(10), isAdult: false },
      { ...media(11), isAdult: true },
      { ...media(12), genres: ['Hentai'] }
    ])
    : notOk(500));

  const result = await newsService.getAiring(44);

  assert.equal(result.length, 1);
  assert.equal(result[0].titulo, 'Anime 10');
});

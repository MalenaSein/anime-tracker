jest.mock('../config/firebase', () => ({ auth: { currentUser: null } }));

const { apiFetch, rewriteMediaUrls, API_ORIGIN } = require('./api');

function okResponse() {
  return { status: 200, ok: true, json: async () => ({}) };
}

// fetch falso que rechaza con AbortError cuando su signal se aborta.
function abortableFetch(onSignal) {
  return jest.fn((url, options) => {
    if (onSignal) onSignal(options.signal);
    return new Promise((resolve, reject) => {
      const fail = () => {
        const error = new Error('aborted');
        error.name = 'AbortError';
        reject(error);
      };
      if (options.signal.aborted) fail();
      else options.signal.addEventListener('abort', fail);
    });
  });
}

describe('rewriteMediaUrls', () => {
  test('resuelve image_url de publicaciones y conserva URLs absolutas', () => {
    const result = rewriteMediaUrls({
      posts: [
        {
          id: 1,
          image_url: '/uploads/club-posts/5-abc.png',
          avatar_url: 'https://cdn.example.com/avatar.png'
        }
      ],
      image_url: ''
    });

    expect(result.posts[0].image_url).toBe(`${API_ORIGIN}/uploads/club-posts/5-abc.png`);
    expect(result.posts[0].avatar_url).toBe('https://cdn.example.com/avatar.png');
    expect(result.image_url).toBe('');
  });
});

describe('apiFetch timeout y cancelación', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('sin signal del caller, pasa un signal abortable a fetch', async () => {
    const fetchMock = jest.fn().mockResolvedValue(okResponse());
    global.fetch = fetchMock;

    const response = await apiFetch('/animes');

    expect(response.status).toBe(200);
    const { signal } = fetchMock.mock.calls[0][1];
    expect(signal).toBeInstanceOf(AbortSignal);
    expect(signal.aborted).toBe(false);
  });

  test('el timeout sigue abortando aunque el caller no pase signal', async () => {
    const realSetTimeout = global.setTimeout.bind(global);
    let timeoutCb = null;
    jest.spyOn(global, 'setTimeout').mockImplementation((cb, delay, ...args) => {
      timeoutCb = cb;
      return realSetTimeout(cb, delay, ...args);
    });

    let capturedSignal;
    global.fetch = abortableFetch((signal) => { capturedSignal = signal; });

    const promise = apiFetch('/animes');
    for (let i = 0; i < 20 && !timeoutCb; i += 1) {
      await new Promise((resolve) => realSetTimeout(resolve, 0));
    }
    expect(timeoutCb).not.toBeNull();
    timeoutCb();

    await expect(promise).rejects.toMatchObject({ code: 'TIMEOUT' });
    expect(capturedSignal.aborted).toBe(true);
  });

  test('propaga la cancelación del caller en vez de reportar timeout', async () => {
    global.fetch = abortableFetch();

    const external = new AbortController();
    external.abort();
    const promise = apiFetch('/animes', { signal: external.signal });

    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
  });
});

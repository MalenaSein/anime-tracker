import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import NewsFeed from './NewsFeed';
import { animeAPI } from '../services/api';

jest.mock('../services/api', () => ({
  animeAPI: { news: jest.fn() }
}));

global.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;

function mount(element) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root.render(element);
  });
}

async function flush() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.clearAllMocks();
});

test('NewsFeed muestra las secciones con los datos reales', async () => {
  animeAPI.news.mockResolvedValue({
    generatedAt: '2026-01-01T00:00:00.000Z',
    airing: [{
      external_id: 'anilist:1',
      titulo: 'Anime en emisión',
      imagen_url: 'https://example.com/a.jpg',
      formato: 'TV',
      generos: 'Action',
      url: 'https://anilist.co/anime/1',
      proximo_episodio: { episodio: 5, fecha: '2026-01-10T00:00:00.000Z' }
    }],
    upcomingSeasons: [{
      external_id: 'anilist:2',
      titulo: 'Nueva temporada',
      tipo: 'temporada',
      fecha_estreno: '2026-04',
      url: 'https://anilist.co/anime/2'
    }],
    upcomingPremieres: [{
      external_id: 'anilist:3',
      titulo: 'Próximo estreno',
      tipo: 'estreno',
      fecha_estreno: '2026-07-05',
      url: 'https://anilist.co/anime/3'
    }],
    announcements: [{
      external_id: 'anilist:3',
      titulo: 'Próximo estreno',
      origen: 'MANGA',
      fuente: 'AniList',
      url: 'https://anilist.co/anime/3'
    }]
  });

  mount(<NewsFeed />);
  await flush();

  expect(animeAPI.news).toHaveBeenCalledTimes(1);
  expect(container.textContent).toContain('En emisión ahora');
  expect(container.textContent).toContain('Próximas temporadas');
  expect(container.textContent).toContain('Próximos estrenos');
  expect(container.textContent).toContain('Anuncios importantes');
  expect(container.textContent).toContain('Anime en emisión');
  expect(container.textContent).toContain('En emisión');

  const link = container.querySelector('.news-card-link');
  expect(link).not.toBeNull();
  expect(link.getAttribute('href')).toBe('https://anilist.co/anime/1');
  expect(link.getAttribute('rel')).toBe('noopener noreferrer');
});

test('NewsFeed muestra un mensaje cuando no hay novedades', async () => {
  animeAPI.news.mockResolvedValue({
    generatedAt: '2026-01-01T00:00:00.000Z',
    airing: [],
    upcomingSeasons: [],
    upcomingPremieres: [],
    announcements: []
  });

  mount(<NewsFeed />);
  await flush();

  expect(container.textContent).toContain('No hay novedades disponibles');
});

test('NewsFeed muestra un error y permite reintentar', async () => {
  animeAPI.news.mockRejectedValueOnce(new Error('No se pudo conectar con el servidor'));

  mount(<NewsFeed />);
  await flush();

  expect(container.textContent).toContain('No se pudo conectar con el servidor');
  const retry = Array.from(container.querySelectorAll('button'))
    .find((button) => button.textContent.includes('Reintentar'));
  expect(retry).not.toBeUndefined();

  animeAPI.news.mockResolvedValueOnce({
    airing: [{ external_id: 'anilist:1', titulo: 'Recuperado' }],
    upcomingSeasons: [],
    upcomingPremieres: [],
    announcements: []
  });

  await act(async () => {
    retry.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(container.textContent).toContain('Recuperado');
});

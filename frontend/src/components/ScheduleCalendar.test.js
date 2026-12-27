import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ScheduleCalendar from './ScheduleCalendar';
import { scheduleAPI } from '../services/api';

jest.mock('../services/api', () => ({
  scheduleAPI: {
    getAll: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn()
  }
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
  window.innerWidth = 1024;
  window.sessionStorage.clear();
  jest.clearAllMocks();
});

test('ScheduleCalendar crea un horario para un anime', async () => {
  scheduleAPI.getAll.mockResolvedValue([]);
  scheduleAPI.create.mockResolvedValue({
    id: 1, anime_id: 5, day: 0, hour: 0, minute: 0, notification_enabled: true
  });

  // Fija el día mostrado en Lunes (0) para que el test no dependa de la fecha.
  window.sessionStorage.setItem('animeTracker:calendarDay', '0');
  window.innerWidth = 480;
  mount(<ScheduleCalendar animes={[{ id: 5, nombre: 'One Piece', estado: 'viendo' }]} />);
  await flush();

  expect(scheduleAPI.getAll).toHaveBeenCalled();

  const agregarButtons = Array.from(container.querySelectorAll('button'))
    .filter((button) => button.textContent.trim().startsWith('Agregar'));
  expect(agregarButtons.length).toBeGreaterThan(0);

  act(() => {
    agregarButtons[0].dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  expect(container.textContent).toContain('Agregar Horario');

  const animeSelect = container.querySelector('select');
  const valueSetter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
  await act(async () => {
    valueSetter.call(animeSelect, '5');
    animeSelect.dispatchEvent(new Event('change', { bubbles: true }));
    await Promise.resolve();
  });

  const modalAdd = Array.from(container.querySelectorAll('button'))
    .filter((button) => button.textContent.trim().startsWith('Agregar'))
    .pop();

  await act(async () => {
    modalAdd.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(scheduleAPI.create).toHaveBeenCalledWith(expect.objectContaining({
    anime_id: 5,
    day: 0,
    hour: 0
  }));
});

test('ScheduleCalendar permite editar un horario existente', async () => {
  scheduleAPI.getAll.mockResolvedValue([
    { id: 11, anime_id: 5, day: 0, hour: 0, minute: 0, notification_enabled: true, anime_nombre: 'One Piece' }
  ]);
  scheduleAPI.update.mockResolvedValue({
    id: 11, anime_id: 5, day: 3, hour: 0, minute: 0, notification_enabled: true, anime_nombre: 'One Piece'
  });

  // Fija el día mostrado en Lunes (0) para que el test no dependa de la fecha.
  window.sessionStorage.setItem('animeTracker:calendarDay', '0');
  window.innerWidth = 480;
  mount(<ScheduleCalendar animes={[{ id: 5, nombre: 'One Piece', estado: 'viendo' }]} />);
  await flush();

  const editButton = container.querySelector('button[aria-label="Editar horario"]');
  expect(editButton).not.toBeNull();
  act(() => {
    editButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  expect(container.textContent).toContain('Editar Horario');

  const selects = container.querySelectorAll('select');
  const valueSetter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
  const daySelect = selects[1];
  await act(async () => {
    valueSetter.call(daySelect, '3');
    daySelect.dispatchEvent(new Event('change', { bubbles: true }));
    await Promise.resolve();
  });

  const saveButton = Array.from(container.querySelectorAll('button'))
    .find((button) => button.textContent.trim() === 'Guardar');
  await act(async () => {
    saveButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(scheduleAPI.update).toHaveBeenCalledWith(11, expect.objectContaining({
    anime_id: 5,
    day: 3,
    hour: 0
  }));
});

const DAY_NAMES = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const todayIndex = () => (new Date().getDay() + 6) % 7;

test('en mobile el calendario abre en el día actual y lo marca como Hoy', async () => {
  window.sessionStorage.clear();
  scheduleAPI.getAll.mockResolvedValue([]);

  window.innerWidth = 480;
  mount(<ScheduleCalendar animes={[]} />);
  await flush();

  const index = todayIndex();
  expect(container.textContent).toContain(DAY_NAMES[index]);
  expect(container.textContent).toContain('Hoy');
  expect(window.sessionStorage.getItem('animeTracker:calendarDay')).toBe(String(index));
});

test('en mobile el calendario conserva el día guardado en sessionStorage', async () => {
  const stored = (todayIndex() + 1) % 7;
  window.sessionStorage.setItem('animeTracker:calendarDay', String(stored));
  scheduleAPI.getAll.mockResolvedValue([]);

  window.innerWidth = 480;
  mount(<ScheduleCalendar animes={[]} />);
  await flush();

  expect(container.textContent).toContain(DAY_NAMES[stored]);
  expect(container.textContent).not.toContain('Hoy');
});

test('en mobile al navegar se persiste el nuevo día', async () => {
  window.sessionStorage.clear();
  scheduleAPI.getAll.mockResolvedValue([]);

  window.innerWidth = 480;
  mount(<ScheduleCalendar animes={[]} />);
  await flush();

  const next = (todayIndex() + 1) % 7;
  const nextButton = container.querySelector('button[aria-label="Día siguiente"]');
  act(() => {
    nextButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  expect(window.sessionStorage.getItem('animeTracker:calendarDay')).toBe(String(next));
});

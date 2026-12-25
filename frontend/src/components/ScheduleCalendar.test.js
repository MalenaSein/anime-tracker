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
  jest.clearAllMocks();
});

test('ScheduleCalendar crea un horario para un anime', async () => {
  scheduleAPI.getAll.mockResolvedValue([]);
  scheduleAPI.create.mockResolvedValue({
    id: 1, anime_id: 5, day: 0, hour: 0, minute: 0, notification_enabled: true
  });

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

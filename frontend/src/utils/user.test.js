import { usernameFromEmail } from './user';

test('usernameFromEmail toma la parte local del email', () => {
  expect(usernameFromEmail('ana.perez@example.com')).toBe('ana.perez');
});

test('usernameFromEmail devuelve vacío si falta el email o el arroba', () => {
  expect(usernameFromEmail(undefined)).toBe('');
  expect(usernameFromEmail(null)).toBe('');
  expect(usernameFromEmail('')).toBe('');
  expect(usernameFromEmail('sin-arroba')).toBe('');
  expect(usernameFromEmail(42)).toBe('');
});

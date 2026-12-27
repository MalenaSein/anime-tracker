// Deriva un nombre de usuario a partir del email cuando el proveedor de auth no
// expone un displayName. El email puede faltar (Firebase sin email) y un
// `email.split('@')` directo lanzaría; devolvemos cadena vacía en ese caso.
export const usernameFromEmail = (email) => {
  if (typeof email !== 'string' || !email.includes('@')) return '';
  return email.split('@')[0];
};

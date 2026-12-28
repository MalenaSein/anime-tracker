// ============================================
// src/config/firebase.js  (FRONTEND)
// Reemplazá los valores con los de tu Firebase Console
// Proyecto → Configuración → Tus apps → firebaseConfig
// ============================================

import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';

const firebaseConfig = {
  apiKey: process.env.REACT_APP_FIREBASE_API_KEY,
  authDomain: process.env.REACT_APP_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.REACT_APP_FIREBASE_PROJECT_ID,
  storageBucket: process.env.REACT_APP_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.REACT_APP_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.REACT_APP_FIREBASE_APP_ID
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

// Idioma de los popups de Firebase (Google, recuperación de contraseña, etc.).
// Sigue el idioma elegido por el usuario, con 'es' como fallback.
const firebaseLanguage = (() => {
  try {
    const stored = localStorage.getItem('language');
    if (stored) return stored;
  } catch {
    // localStorage no disponible
  }
  return (typeof navigator !== 'undefined' && navigator.language) || 'es';
})();
auth.languageCode = firebaseLanguage;
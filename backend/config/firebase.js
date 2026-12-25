// ============================================
// config/firebase.js
// Inicialización de Firebase Admin SDK para el backend
// ============================================

const fs = require('fs');
const path = require('path');
const admin = require('firebase-admin');

function loadServiceAccount() {
  const candidates = [
    path.join(__dirname, '..', 'firebase-service-account.json'),
    path.join(__dirname, '..', '..', 'firebase-service-account.json')
  ];

  for (const file of candidates) {
    if (fs.existsSync(file)) {
      return require(file);
    }
  }

  return null;
}

if (!admin.apps.length) {
  try {
    const { FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY } = process.env;
    const hasEnvCreds = Boolean(FIREBASE_PROJECT_ID && FIREBASE_CLIENT_EMAIL && FIREBASE_PRIVATE_KEY);
    const hasPartialEnvCreds = Boolean(FIREBASE_PROJECT_ID || FIREBASE_CLIENT_EMAIL || FIREBASE_PRIVATE_KEY);

    if (hasEnvCreds) {
      admin.initializeApp({
        credential: admin.credential.cert({
          projectId: FIREBASE_PROJECT_ID,
          clientEmail: FIREBASE_CLIENT_EMAIL,
          privateKey: FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n')
        })
      });
      console.log('✅ Firebase Admin inicializado con variables de entorno');
    } else {
      // Config por variables incompleta (o ausente): intentamos el archivo JSON
      // antes de deshabilitar la autenticación Firebase.
      const serviceAccount = loadServiceAccount();

      if (serviceAccount) {
        admin.initializeApp({
          credential: admin.credential.cert(serviceAccount)
        });
        console.log('✅ Firebase Admin inicializado con archivo JSON');
      } else if (hasPartialEnvCreds) {
        console.warn('⚠️ Configuración de Firebase parcial: definí FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL y FIREBASE_PRIVATE_KEY, o colocá firebase-service-account.json. Por ahora se usa solo autenticación JWT legacy.');
      } else {
        console.warn('⚠️ Firebase Admin no configurado. Se usará solo autenticación JWT legacy.');
      }
    }
  } catch (error) {
    console.error('❌ No se pudo inicializar Firebase Admin:', error.message);
    console.error('   La autenticación Firebase quedará deshabilitada.');
  }
}

module.exports = admin;
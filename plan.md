# Plan de auditoría y corrección - Anime Tracker

Fecha: 2026-12-25 (actualizado con Mercado Pago, Stripe opcional, funciones sociales, chat/publicaciones de clubes y notificaciones)
Alcance: revisión de `backend/` y `frontend/src/`, build del frontend, tests unitarios backend y tests de componentes frontend. No se realizaron pruebas contra la base de datos de producción, Firebase ni Web Push reales.

## Estado actual

- Build frontend: compila correctamente con `CI=false node node_modules/react-scripts/bin/react-scripts.js build`.
- Tests backend: 88/88 pasan (`npm --prefix backend test`).
- Tests frontend: 15/15 pasan (`CI=true node node_modules/react-scripts/bin/react-scripts.js test --watchAll=false`).
- Build frontend local actual: `main.47bf3421.js` y `main.46c47b98.css`.
- Frontend en GitHub Pages: sirve `main.e6545d2e.js` y `main.46c47b98.css` del commit `bf49a1af` (incluye preferencias de notificaciones, página de clubes, animes únicos, nueva navegación móvil y rediseño de Clubes).
- Backend en Render: `/health` respondió 200 con `db.ready: true` en el commit `5d8e0a19` (chat/publicaciones de clubes). Quedan pendientes de deploy `1734356f` (eliminación de `pausado`) y `565594f8` (preferencias de notificaciones, página de clubes y animes únicos). Los cobros siguen apagados hasta configurar `BILLING_ENABLED=true` y credenciales de Mercado Pago (o Stripe con entidad no argentina).
- P0-4 (cuentas legacy): implementada la **Opción A** (verificación de email en Firebase, pantalla de reenvío/bloqueo y vínculo legacy solo con email verificado o Google).
- Servidor backend: arranca aunque la DB falle, con reintentos cada 15 s (`DB_RETRY_MS`), `/ping` y `/health`.

## Estado de ejecución (actualizado 2026-12-24)

### Completado

- **Fase 1–5 (commits `dd945dc3`, `2cae894d`, `22384856`)**:
  - **Fase 1 (P0 auth/cuentas)**: `authMiddleware` separa verificación Firebase de MySQL y devuelve 503 sin desloguear; `changeUsername` funciona sin `JWT_SECRET`; registro sincroniza el username elegido y hace rollback ante conflicto; `/auth/me` expone `hasPassword`; `ProfileModal` pide contraseña según `hasPassword`; borrado de cuenta elimina MySQL y luego Firebase con error 502 explícito; cuenta legacy recuperable vía verificación de email (Opción A) con pantalla `VerifyEmail`.
  - **Fase 2 (P1-1 notificaciones)**: toggle `notification_enabled` por horario en `ScheduleCalendar`; scheduler filtra `a.estado = 'viendo'`; logout desuscribe push (navegador + backend); error de carga del calendario fuera del modal con Reintentar; hora con `padStart`; zona horaria configurable (`SCHEDULER_TIMEZONE`); log de envío solo si el push tuvo éxito; `PUBLIC_APP_URL` para fallback de deep links.
  - **Fase 3 (P1-2/P1-3 portadas e importación)**: eliminado botón manual “Actualizar portadas”; portada automática al crear/editar anime (bundled primero, fallback AniList/Jikan, concurrencia limitada y caché de fallos); `/refresh-covers` usado internamente por la importación; límite JSON 2 MB con manejo 400/413; parser TSV con estrellas, rating numérico 0-5 y vacío como `null`; input acepta `.json/.tsv/.txt`; errores de importación visibles en el modal; tests de portadas.
  - **Fase 4 (P1-4/P1-5 UX y validaciones)**: rating en edición móvil; estrellas visibles en abandonados con rating; bloqueo de doble click en capítulos (`updatingCaps`); calificación 0/null preservada y modal de rating reseteado al cancelar; validaciones de longitud de nombre/tipo y `isValidRating` rechaza string vacío; helper `dbErrors` traduce errores de DB a 503; acción **Mover a Por Ver** en el menú de animes (móvil y desktop); tests unitarios de validaciones, auth, DB y parser TSV.
  - **Fase 5 (P2 PWA/música/docs)**: manifest con `start_url`/`scope` relativos (`./`); SW sin `skipWaiting` en install y confirmación única de actualización recargando al `controllerchange`; `MusicPlayer` clampeado al redimensionar/minimizar y `touch-action: none` en el handle; README y `.env.example` actualizados (MySQL/TiDB, tests, legacy, offline shell, notificaciones); aviso de actualización PWA con botón **Actualizar** en la UI; documentación de edición de horarios y playlist fija de música.
- **Fase 7 (commit `faa978c9`)**: tablas `anime_ratings`, `streaming_services` (seed inicial) y `anime_streaming`; endpoints `/api/animes/:id/ratings` (GET/PUT/DELETE) y `/api/streaming` (servicios y fuente preferida); UI `AnimeDetailsModal` accesible desde el menú de cada anime; validaciones 1-5 enteros, ownership y URL https; scheduler con `targetUrl`/`fallbackUrl`, deep link a streaming o app y notificaciones in-app; SW v5 con sanitización de URL y `notificationclick`; tests backend (rating/streaming/links).
- **Fase 8 (commit `86fea93a`)**: tablas `user_profiles`, `user_stats`, `xp_events`, `achievements` (seed) y `user_achievements`; endpoints `/api/profile/me` y `/api/profile/:username` (privado por defecto, avatar por URL https, bio, color, favorito); XP idempotente con topes diarios, niveles cada 100 XP y logros; integración en completar/calificar/streaming; UI de perfil/progreso/logros en `ProfileModal`, avatar en `Navbar`; tests backend (`profileXp.test.js`).
- **Fase 9 (commit `86fea93a`)**: tablas `plans` (seed free/premium), `subscriptions` y `billing_events`; `entitlements.js`, `billingProvider.js` stub, `/api/billing/me|plans|checkout|webhook` y entitlements en `/auth/me`; flags `BILLING_ENABLED=false` y `ADS_ENABLED=false` por defecto; frontend `useEntitlements`, `AdSlot` (no renderiza si está apagado) y panel Premium en el perfil; checkout responde 503 `BILLING_DISABLED` hasta configurar proveedor; tests backend (`billing.test.js`).
- **Tests de componentes (commit `1263804a`)**: 3 pruebas nuevas para `AnimeDetailsModal` (streaming, validación, rating temporada) y `ProfileModal` (perfil/progreso/logros/privacidad); total frontend 6/6; documentación y `plan.md` actualizados.
- **Funciones sociales y mejoras de UX**: tablas `friendships`, `clubs` y `club_members`; endpoints `/api/social/*` y `/api/clubs/*` para buscar usuarios, solicitudes/amistades, crear/unirse/salir/eliminar clubes y ver miembros; `SocialModal` accesible desde Navbar y MobileNav; ficha completa en **Ver detalle del anime**; retirada la búsqueda en Google; menú móvil de 3 puntos al costado del contador de capítulos; actualización optimista de capítulos y backend sin búsqueda externa de portada al actualizar capítulos/estado; tests backend sociales (52/52) y componentes (8/8).
- **Integración real de pagos con Stripe (2026-12-24)**: `billingProvider.js` crea Checkout Sessions y sesiones del Customer Portal, valida la firma `stripe-signature` del webhook con raw body y procesa eventos de forma idempotente (`billing_events`), actualizando `subscriptions` con `provider_customer_id` y `current_period_end`; `billingController.js` expone checkout con validación de plan/Premium previo, `POST /api/billing/portal` e informa `billingConfigured`; `initDatabase.js` agrega `provider_customer_id` y precio/moneda Premium configurables; `PremiumModal.jsx` permite seleccionar Premium, iniciar checkout/portal y muestra si falta configuración del servidor, y `useEntitlements` tiene refresh; Dashboard procesa el retorno `?billing=success|cancel|portal`. Flags siguen apagados por defecto (`BILLING_ENABLED=false`, `ADS_ENABLED=false`). Tests backend 58/58 en ese commit (luego 62/62 con notificaciones); frontend 8/8 en ese commit (luego 9/9) y build OK.
- **Notificaciones sociales (2026-12-24)**: tabla `notifications`; servicio `notificationService.js` persiste notificaciones y dispara Web Push genérico (`sendPushToUser`, con fallback sin VAPID); al enviar solicitud se notifica al destinatario (`friend_request`) y al aceptarla se notifica al solicitante (`friend_accepted`, incluso en aceptación automática de solicitud inversa); endpoints `GET /api/notifications`, `POST /api/notifications/:id/read`, `POST /api/notifications/read-all`; `NotificationBell` en Navbar con contador, polling, marcar todas y click que abre Amigos; `?social=friends` abre la sección social. Tests backend 62/62 y frontend 9/9; build OK.
- **Mercado Pago para Argentina (2026-12-25)**: `billingProvider.js` ahora es un facade que elige proveedor (`BILLING_PROVIDER`, por defecto `mercadopago`) y conserva Stripe en `stripeProvider.js`; `mercadoPagoProvider.js` crea suscripciones `preapproval` pendientes (`POST /preapproval`), devuelve `init_point` (quitando `activation` por incidencia MLA), valida webhooks con `x-signature`/`x-request-id`/`data.id`, deduplica en `billing_events`, consulta el preapproval y actualiza `subscriptions` (`pending/paused` → `past_due`, `authorized` → `active`, `cancelled` → `canceled`); `POST /api/billing/portal` cancela la suscripción MP activa; `/api/billing/plans` expone `billingProvider`; `PremiumModal.jsx` muestra textos de Mercado Pago, pide confirmación para cancelar y muestra aviso de cancelación. Tests backend 72/72 y frontend 9/9; build y docs actualizados.
- **Chat grupal y publicaciones de clubes (2026-12-25)**: tablas `club_posts` (hasta 1000 caracteres) y `club_messages` (hasta 500 caracteres); endpoints `GET/POST/DELETE /api/clubs/:id/posts` y `/api/clubs/:id/messages` solo para miembros, con borrado permitido al autor o dueño del club; `SocialModal.jsx` suma pestañas **Publicaciones**, **Chat grupal** (polling cada 5 s) y **Miembros**, con formularios, contadores, borrado y desplazamiento automático al detalle al tocar **Ver**; `clubAPI` amplía sus métodos; tests backend 81/81 y frontend 10/10; build OK.
- **Eliminación del estado `pausado` (2026-12-25)**: se quitó de `ESTADOS_ANIME`, del ENUM de `animes`, de las importaciones, del menú/etiquetas de `AnimeCard`, de las pestañas del dashboard y de `AnimeDetailsModal`; la migración de `initDatabase.js` actualiza los animes `pausado` a `abandonado` antes de modificar el ENUM, y las importaciones legacy con `Pausado` se normalizan a `abandonado`; tests backend 82/82, frontend 10/10 y build OK (`main.c1fca7aa.js`).
- **Navegación móvil (2026-12-25)**: la barra superior muestra las categorías (**Viendo**, **Por Ver**, **Completados**, **Abandonados**) y **Estadísticas** en móvil; la barra inferior queda con **Animes**, **Social**, **Calendario** y **Menú**. **Animes** abre directo **Viendo** (sin selector de categorías) y **Social** abre una hoja con **Amigos** y **Clubes**. Tests frontend 15/15 y build OK (`main.d970ad9e.js`).
- **Preferencias de notificaciones, página de clubes y animes únicos (2026-12-25)**: tabla `notification_settings` y endpoints `GET/PUT /api/notifications/settings`; `notificationService.notifyUser` filtra las categorías `calendar`, `friend_requests`, `club_posts` y `club_chat` antes de persistir/enviar push y el scheduler de calendario respeta `calendar_enabled`; `ProfileModal` suma **Notificaciones** con toggles; `SocialModal` queda solo para amigos y los clubes se movieron a la página `ClubsPage` con acceso desde Navbar, menú de usuario, MobileNav y botón **Ir a Clubes**, además de deep link `?view=clubs&club=<id>` y notificaciones de publicaciones/chat con link directo al club; crear o renombrar un anime a un nombre ya existente del mismo usuario devuelve `409` (`LOWER(TRIM(nombre))`); tests backend 88/88, frontend 13/13 y build OK (`main.1402c629.js`).
- **Ajuste móvil y rediseño de Clubes (2026-12-25)**: se quitó **Calendario** de la barra superior móvil para no duplicarlo con la barra inferior; **Clubes** pasó a un diseño tipo Twitter/X de tres columnas en escritorio (sidebar de clubes, feed central, comunidad/reglas) y vista lista/detalle en móvil, conservando crear/unir/salir/eliminar club, publicaciones, chat, miembros y deep links. Tests frontend 15/15, build local OK (`main.47bf3421.js`) y GitHub Pages desplegado (`main.e6545d2e.js`, commit `bf49a1af`).

### Pendiente

- **Fase 6 (deploy y prueba E2E en producción)**:
  - ~~Hacer redeploy manual en Render~~ (hecho: el backend pasó a `1263804a`; verificar el próximo deploy con funciones sociales).
  - Verificar en `/health` el commit nuevo y que la DB creó las tablas nuevas (`anime_ratings`, `streaming_services`, `anime_streaming`, `user_profiles`, `user_stats`, `xp_events`, `achievements`, `user_achievements`, `plans`, `subscriptions`, `billing_events`, `friendships`, `clubs`, `club_members`, `club_posts`, `club_messages`, `notifications`, `notification_settings`).
  - Probar en producción: registro/login/logout/Google/reset/verificación de email; CRUD de animes, **Mover a Por Ver**, **Ver detalle del anime** y rechazo de duplicados; importar JSON/TSV; calendario y push real; ratings de temporada/episodio y streaming con deep links; perfil/XP/logros/privacidad y preferencias de notificaciones; amigos y página separada de clubes con notificaciones de solicitud/aceptación, publicaciones y chat grupal abriendo el club desde la notificación; Premium deshabilitado/checkout 503 o checkout real de Mercado Pago si se configura sandbox; PWA/offline shell/aviso de actualización; música; contador de capítulos en móvil.
  - Revisar logs de Render durante las pruebas.
- **Pendientes opcionales / fuera de alcance actual**:
  - Tests de integración con MySQL/TiDB de prueba (no hay DB local en el entorno).
  - Probar Mercado Pago en sandbox con credenciales reales: configurar access token, webhook secret y precio; validar alta, autorización, renovación, pago rechazado, cancelación desde la app y desde Mercado Pago, y webhook duplicado. Definir precio, moneda, prueba gratuita y política de reembolsos. Stripe queda como opción solo para entidades en países soportados (no empresas argentinas locales).
  - Anuncios reales con consentimiento, límites y revisión legal (hoy `AdSlot` no renderiza nada con `ads.enabled=false`).
  - Subida de avatares con Firebase Storage u otro storage persistente (hoy se usa URL https validada).

## Resumen ejecutivo

| Prioridad | Tema | Estado |
| --- | --- | --- |
| Crítica | Registro Firebase pierde el username elegido | Hecho (`dd945dc3`) |
| Crítica | Cambiar username falla con 500 si falta `JWT_SECRET` | Hecho (`dd945dc3`) |
| Crítica | Error de DB en auth se reporta como 401 y desloguea | Hecho (`dd945dc3`) |
| Crítica | Cuentas legacy sin flujo de acceso/migración claro | Hecho: Opción A (`dd945dc3`) |
| Crítica | Eliminar cuenta falla en cuentas legacy vinculadas | Hecho (`dd945dc3`) |
| Media | Push sin toggle por horario, notifica animes terminados y queda activo al cerrar sesión | Hecho (`dd945dc3`) |
| Media | Botón manual de portadas debe eliminarse y actualizarse automáticamente al crear/modificar animes | Hecho (`dd945dc3`) |
| Media | Importación corta por límite 100kb y rating TSV numérico se pierde | Hecho (`dd945dc3`) |
| Media | Edición móvil sin rating y otros gaps de UI | Hecho (`dd945dc3`) |
| Media | Validaciones incompletas y errores DB como 500 en vez de 503 | Hecho (`dd945dc3`) |
| Media | PWA: scope de manifest, offline solo shell | Hecho/documented (`dd945dc3`) |
| Baja | README/env de ejemplo desactualizados, tests insuficientes | Docs y tests unitarios/componentes hechos; falta integración con DB |
| Nueva | Ratings por temporada/episodio y streaming con deep links | Hecho (`faa978c9`) |
| Nueva | Perfiles, XP, niveles, logros y privacidad | Hecho (`86fea93a`) |
| Nueva | Entitlements Premium/ads con flags apagados | Hecho (`86fea93a`) |
| Nueva | Integración Stripe (checkout, portal, webhook firmado, UI Premium) | Hecho (2026-12-24; Stripe opcional, no usable por empresas argentinas locales) |
| Nueva | Integración Mercado Pago para Argentina (preapproval, webhook firmado, cancelación, UI) | Hecho (2026-12-25; flags apagados; falta configurar credenciales y prueba sandbox) |
| Deploy | Backend Render actualizado y E2E de producción | Render en `5d8e0a19` al último chequeo; Pages en `main.e6545d2e.js` (`bf49a1af`); falta deploy backend de `1734356f` y `565594f8`, configurar credenciales de pago y E2E completo |
| Nueva | Amigos, solicitudes y clubes (crear/unirse/miembros) | Hecho (funciones sociales) |
| Nueva | Notificaciones de solicitud/aceptación (campanita + push) | Hecho (`cbada9ee`; verificar deploy) |
| Nueva | Chat grupal y publicaciones de miembros en clubes (solo miembros, borrado autor/dueño) | Hecho y desplegado (`5d8e0a19`; tablas verificadas en producción) |
| Nueva | Eliminar estado `pausado` (unificado con `abandonado`) | Hecho (2026-12-25; migración de DB, importación legacy y UI; Pages desplegado, backend pendiente) |
| Nueva | Preferencias de notificaciones por categoría (calendario, amigos, clubes, chat) | Hecho (2026-12-25; tabla y endpoints nuevos; backend pendiente de deploy) |
| Nueva | Página separada de Clubes y deep link a un club | Hecho (2026-12-25; `ClubsPage`, accesos en Navbar/MobileNav/menú y link desde notificaciones) |
| Nueva | Evitar animes duplicados por usuario | Hecho (2026-12-25; creación y renombrado rechazan duplicados con 409) |
| Nueva | Navegación móvil con barra superior de categorías y botón Social | Hecho (2026-12-25; Animes abre Viendo por defecto; Social reemplaza Estadísticas en la barra inferior; Calendario solo en la barra inferior) |
| Nueva | Rediseño de Clubes tipo Twitter/X | Hecho y desplegado (2026-12-25; tres columnas en escritorio, lista/detalle en móvil, `bf49a1af`) |

## Inventario de funcionalidades

### Completas (según código)

- Autenticación Firebase: registro email/contraseña, login, Google, logout, recuperación de contraseña, verificación de email y persistencia/refresco de token.
- CRUD de animes: crear, listar, editar nombre/tipo/capítulos, eliminar con confirmación, búsqueda en Google, **Mover a Por Ver**, portadas automáticas y rechazo de nombres duplicados por usuario.
- Estados: `viendo`, `por_ver`, `completado`, `abandonado`; controles de capítulos; finalizar con rating; abandonar, retomar, nueva temporada. Los animes con el antiguo estado `pausado` se migran a `abandonado` y las importaciones legacy de `pausado` se normalizan a `abandonado`.
- Filtros y orden: tipo, rating, nombre, episodios, rating y recientes.
- Estadísticas: episodios totales, completados, rating promedio, top de tipos.
- Importación JSON/TSV: deduplicación, actualización de portadas existentes, reemplazo transaccional, reparación desde JSON incluido y manejo de 400/413.
- Calendario: CRUD de horarios en desktop y móvil, toggle de notificación, suscripción push, scheduler cada minuto en zona configurable, service worker con push/click y notificaciones in-app.
- Ratings y streaming: calificación 1-5 por temporada y episodio, fuentes de streaming con URL https y servicio preferido, deep links en push/SW.
- Perfil y gamificación: avatar por URL, bio, color de acento, favorito, perfil público/privado, XP con topes diarios, niveles y logros.
- Monetización apagada por defecto: planes free/premium, entitlements, Mercado Pago (preapproval/webhook/cancelación) y Stripe opcional, `AdSlot` y panel Premium; sin cobros ni anuncios reales hasta configurar credenciales.
- PWA/música: service worker con cache del shell, aviso de actualización, instalación, reproductor de YouTube con playlist fija.
- Infra: `/ping` y `/health`, arranque degradado con reintentos, CORS, Helmet, rate limit, `PUBLIC_APP_URL`.

### Problemas de la auditoría original (ya corregidos)

Todos los P0/P1/P2 detectados en la auditoría original fueron corregidos en `dd945dc3`/`2cae894d`/`22384856` y las funciones nuevas se agregaron en `faa978c9`/`86fea93a`/`1263804a`. Queda como parcial únicamente:
- Integración con una DB MySQL/TiDB de prueba y pruebas E2E en producción del backend actualizado (Fase 6).

## Problemas detallados y cómo actuar

> Registro histórico de la auditoría original. Las acciones recomendadas fueron implementadas en los commits `dd945dc3`, `2cae894d` y `22384856`; las funcionalidades nuevas, en `faa978c9`, `86fea93a` y `1263804a`.

### P0-1. Registro pierde el username elegido

Evidencia:
- `frontend/src/hooks/useAuth.js:45-48`: crea usuario, actualiza `displayName`, pero el listener de `onIdTokenChanged` puede ejecutarse antes y llamar a `GET /api/auth/me`.
- `frontend/src/App.js:19-36`: en cada cambio de token llama a `authAPI.me()`.
- `backend/middleware/authMiddleware.js:33-37`: si no existe el usuario en MySQL, lo crea con `decodedFirebase.name` o el prefijo del email.

Impacto:
- El usuario elige "otaku123" al registrarse, pero en MySQL queda, por ejemplo, "juan" (prefijo del email). Al recargar se pierde el username elegido.
- Si el username ya existe, el backend agrega un sufijo sin avisar.

Acción recomendada:
1. En `useAuth.register`, después de `updateProfile`, forzar token nuevo:
   ```js
   await updateProfile(result.user, { displayName: username });
   await result.user.getIdToken(true);
   const me = await authAPI.me();
   await authAPI.changeUsername(username);
   ```
2. En backend, `changeUsername` debe devolver error claro si el nombre está ocupado, y no debe fallar por `JWT_SECRET` (ver P0-2).
3. Si falla `changeUsername` en el registro, mostrar el error en `Register.jsx` o deshacer el registro de Firebase. No continuar como si el username se hubiera guardado.
4. Opcional backend: un endpoint de registro que reciba `username` además del token y haga el upsert en una sola operación, para eliminar la carrera de raíz.

Criterio de aceptación:
- Registrarse con un username nuevo, recargar la página y ver ese username.
- Registrarse con un username tomado muestra error y no crea una cuenta con nombre silenciosamente cambiado.

### P0-2. Cambiar username devuelve 500 si falta `JWT_SECRET`

Evidencia:
- `backend/controllers/authController.js:162`: `changeUsername` siempre ejecuta `signToken(updatedUser[0])`.
- `.env.example` y `server.js` documentan `JWT_SECRET` como opcional.

Impacto:
- En un deploy Firebase-only sin `JWT_SECRET`, el cambio se aplica en MySQL y Firebase, pero la API responde 500. El frontend muestra error y el usuario cree que no se guardó.

Acción recomendada:
1. En `changeUsername`, devolver el usuario sin token o firmar solo si `process.env.JWT_SECRET` existe.
2. Idealmente, dejar de devolver JWT legacy en endpoints usados por Firebase; el frontend no lo consume.
3. Revisar `register`/`login` legacy: si `JWT_SECRET` no está configurado, devolver 503/401 con mensaje claro en vez de 500.
4. Agregar test unitario de `changeUsername` con y sin `JWT_SECRET`.

Criterio de aceptación:
- Con `JWT_SECRET` vacío, cambiar username responde 200 y el nombre persiste tras recargar.

### P0-3. Una caída de DB puede desloguear a todos

Evidencia:
- `backend/middleware/authMiddleware.js`: dentro del `try` de Firebase se hacen consultas a MySQL. Si MySQL falla, el `catch` solo re-lanza expirado/revocado; el resto cae al fallback JWT, que falla y devuelve 401.
- `frontend/src/services/api.js`: ante 401 reintenta con token nuevo; si sigue 401 dispara `auth:expired`; `App.js` hace `signOut`.

Impacto:
- Si la DB se cae o reinicia, el frontend interpreta "token inválido" y cierra sesión. Se pierde la ventaja del arranque degradado.

Acción recomendada:
1. Separar la verificación del token Firebase de las operaciones de DB:
   ```js
   let decodedFirebase = null;
   if (admin.apps.length) {
     try {
       decodedFirebase = await admin.auth().verifyIdToken(token);
     } catch (firebaseError) {
       if (firebaseError.code === 'auth/id-token-expired' ||
           firebaseError.code === 'auth/id-token-revoked') {
         return res.status(401).json({ error: 'Sesión expirada...', code: 'TOKEN_EXPIRED' });
       }
       // otros errores: seguir al fallback JWT legacy
     }
   }

   if (decodedFirebase) {
     try {
       // búsqueda/creación de usuario en MySQL
       req.user = { ... };
       return next();
     } catch (dbError) {
       console.error('DB error en authMiddleware:', dbError);
       return res.status(503).json({
         error: 'Base de datos no disponible. Intentá nuevamente más tarde.',
         code: 'DB_UNAVAILABLE'
       });
     }
   }
   ```
2. No tocar el comportamiento de expirado/revocado.
3. Verificar que `api.js` no dispare logout ante 503 (hoy solo lo hace ante 401; mantenerlo).
4. Opcional: helper `isDbUnavailableError(error)` para reutilizar en controladores.

Criterio de aceptación:
- Con la DB apagada, una request autenticada responde 503 y el usuario sigue logueado; al volver la DB, la app continúa funcionando sin relogin.

### P0-4. Cuentas legacy sin flujo claro de acceso/migración

Evidencia:
- La UI solo usa Firebase (`useAuth.js`, `Login.jsx`, `Register.jsx`).
- `backend/routes/authRoutes.js` mantiene `/auth/register` y `/auth/login` legacy, pero el frontend no los usa.
- `authMiddleware.js` vincula un usuario legacy por email solo si `email_verified === true` o el proveedor es Google.
- El registro Firebase con email/contraseña no envía email de verificación y no hay pantalla para verificarlo.

Impacto:
- Un usuario con animes en la DB vieja y contraseña local no puede entrar desde la UI nueva. Solo puede usar Google con el mismo email (si coincide) o queda bloqueado con `EMAIL_NOT_VERIFIED`.
- Si la base nueva está vacía, el riesgo es bajo; si se migraron datos viejos, es crítico.

Opciones:
- Opción A (mínima): agregar verificación de email al registro Firebase (`sendEmailVerification`), pantalla "Reenviar verificación" y bloquear/avisar hasta verificar; documentar que usuarios viejos deben registrarse con el mismo email y verificar, o usar Google.
- Opción B (recomendada si hay usuarios legacy): endpoint backend `/api/auth/firebase-token` que valide email/contraseña legacy con bcrypt, cree/obtenga el usuario en Firebase Admin (o use el UID ya vinculado), genere un custom token y devuelva el token. En frontend, botón "Soy usuario antiguo" que pida email/contraseña, llame al endpoint y haga `signInWithCustomToken`. Luego actualizar `firebase_uid` en MySQL.
- Opción C: restaurar un login legacy completo en frontend con JWT y adaptar `App.js` para sesiones JWT. Es la más invasiva.

Decisión requerida: confirmar si existen usuarios/animes legacy que deban recuperarse. Si no, implementar Opción A y dejar documentado.

### P0-5. Eliminar cuenta falla en cuentas híbridas y orden de borrado

Evidencia:
- `frontend/src/components/ProfileModal.jsx:16`: `isFirebaseUser = user?.authMethod === 'firebase'`.
- `backend/controllers/authController.js:183-189`: `isFirebaseOnly = firebase_uid && password === 'FIREBASE_AUTH'`. Si no, exige contraseña.
- `authController.js:198`: borra primero Firebase, luego MySQL; si falla MySQL queda fila huérfana.

Impacto:
- Usuario legacy vinculado a Firebase inicia sesión con Firebase; el frontend no muestra campo contraseña, manda contraseña vacía y el backend responde 400. No puede eliminar la cuenta desde la UI.
- Si Firebase se borra y MySQL falla, el email queda asociado a una fila con `firebase_uid` viejo y un nuevo registro puede recibir `ACCOUNT_CONFLICT`.

Acción recomendada:
1. En `getMe` devolver `hasPassword` (o `authProvider`) calculado en backend: `user.password !== 'FIREBASE_AUTH'`.
2. En `ProfileModal` mostrar campo contraseña cuando `user.hasPassword` sea true, no según `authMethod`.
3. En backend, validar contraseña antes de tocar Firebase.
4. Orden de borrado:
   - Abrir transacción/eliminar datos en MySQL y hacer commit.
   - Luego intentar borrar en Firebase.
   - Si falla Firebase (salvo `auth/user-not-found`), loguear error crítico y responder 502 con mensaje; el usuario puede reloguear y reintentar. Alternativa más segura: borrar Firebase primero y si falla abortar sin tocar DB; si DB falla después, reintentar o dejar registro de compensación. Elegir una y documentarla.
5. Probar con usuario solo Firebase y usuario híbrido.

Criterio de aceptación:
- Ambos tipos de cuenta pueden eliminarse desde la UI; no quedan filas huérfanas bloqueando el email.

### P1-1. Notificaciones push y calendario

Evidencia:
- `ScheduleCalendar.jsx`: no hay UI para `scheduleAPI.update`; `notification_enabled` siempre se envía `true` al crear.
- `backend/jobs/notificationScheduler.js`: el query no filtra `a.estado`, por lo que notifica animes completados/abandonados.
- `NotificationButton.jsx`: al cerrar sesión la suscripción del navegador y la fila en DB quedan asociadas al usuario anterior hasta que otro inicie sesión.
- `ScheduleCalendar.jsx`: `errorMsg` de `loadSchedules` solo se muestra dentro del modal; con modal cerrado no se ve.
- Label del modal no usa `padStart` para la hora (`9:00` en vez de `09:00`).
- Scheduler usa zona horaria fija `America/Argentina/Buenos_Aires`.

Acción recomendada:
1. Agregar en cada schedule un botón/toggle para llamar `scheduleAPI.update(id, { notification_enabled: !actual })`, actualizar estado local y mostrar error si falla.
2. En scheduler, agregar `AND a.estado = 'viendo'` (o decisión equivalente) al query.
3. Al hacer logout:
   - Opción recomendada: desuscribir el navegador y llamar `DELETE /api/push/unsubscribe` antes de `signOut`. El usuario deberá reactivar notificaciones al volver a entrar.
   - Alternativa: mantener suscripción pero desasociar en backend; requiere endpoint y aceptar que el navegador sigue suscripto.
4. Mostrar error de carga del calendario fuera del modal con botón Reintentar.
5. Formatear hora con `padStart(2, '0')`.
6. Hacer configurable la zona horaria por env (`SCHEDULER_TIMEZONE`) o documentar que es Argentina.
7. En scheduler, loguear "enviada" solo si `sendEpisodeNotification` devuelve `true`; evaluar reintento o no marcar como enviada cuando falla.
8. Si se quiere editar horario completo, agregar edición de día/hora/minuto/anime o documentar que se elimina y recrea.

### P1-2. Portadas automáticas (eliminar botón manual)

Evidencia:
- Existe un botón "Actualizar portadas" en la UI que dispara la reparación manual.
- `backend/controllers/animeController.js:189-223`: `refreshCovers` solo busca en el map de `imports/animes.json`; no usa `obtenerImagenAnime` (AniList/Jikan) para nombres faltantes ni detecta URLs rotas.

Impacto:
- Animes agregados manualmente que no encontraron portada al crearse, o importados con nombres propios, quedan con placeholder para siempre. "Actualizar portadas" no los arregla.

Cambios requeridos:
1. Eliminar el botón "Actualizar portadas" de la UI y cualquier acción manual visible equivalente.
2. Resolver/actualizar la portada automáticamente:
   - Al crear un anime nuevo, buscar portada automáticamente.
   - Al modificar cualquier dato de un anime existente, verificar/actualizar la portada automáticamente; si la edición no cambia el nombre y ya tiene portada válida, puede omitirse la llamada externa para evitar tráfico innecesario, pero la actualización debe quedar cubierta sin acción del usuario.
   - Si se requiere que cada edición refresque, hacerlo en segundo plano o con cola/debounce para no bloquear el guardado.
3. Para resolver portadas:
   - Buscar primero en `bundledCovers` (sin llamadas externas).
   - Si no está, llamar `obtenerImagenAnime(row.nombre)` con límite de concurrencia (por ejemplo 2-3) y timeout existente.
   - Si encuentra, actualizar `imagen_url`; si no, conservar la actual/placeholder y registrar el fallo.
4. Si falla la búsqueda externa, no impedir crear/editar el anime.
5. Opcional: cachear resultados o guardar flag/columna para no repetir búsquedas externas innecesarias.
6. Tests del flujo automático en creación/edición con mock de `obtenerImagenAnime`.

### P1-3. Importación

Evidencia:
- `backend/server.js:63`: `express.json({ limit: '100kb' })`.
- `backend/controllers/animeController.js:241`: permite hasta 500 animes.
- `imports/animes.json` pesa ~36 KB para 134 animes; 500 con portadas superan 100 KB.
- `frontend/src/components/ImportAnimeModal.jsx:26`: rating TSV solo cuenta emojis `⭐`.
- `ImportAnimeModal.jsx:175`: input file acepta solo `.json`; TSV solo se pega.
- UI no muestra detalle de `result.errors`.

Acción recomendada:
1. Subir límite JSON a 1-2 MB para `/api/animes/import` o global; manejar `entity.too.large` con 413 JSON claro.
2. Parser TSV:
   - Contar estrellas `⭐`.
   - Si no hay estrellas, intentar `Number(rating)`; si es entero 0-5 usarlo; si viene vacío, `null`.
   - Validar columnas después de quitar el id numérico.
3. Aceptar archivos `.json,.tsv,.txt` en el input.
4. Mostrar en el modal los primeros errores de importación (`result.errors`) para que el usuario sepa qué falló.
5. Tests unitarios para parser y normalización con casos numéricos, estrellas, vacío e inválido.

### P1-4. Edición móvil y UX de tarjetas

Evidencia:
- `frontend/src/components/AnimeCard.jsx` versión móvil: edición solo nombre, tipo y capítulos; no rating.
- Estrellas solo se muestran para `completado`; un `abandonado` con rating no las muestra.
- No hay acción para pasar un anime de `viendo` a `por_ver`.
- `handleUpdateCapitulos` usa `anime.capitulos_vistos + delta` sin bloquear botones; clicks rápidos pueden perder incrementos.
- `calificacion: editedData.calificacion || anime.calificacion` no permite guardar 0.
- Modal de rating conserva selección al cancelar; no permite finalizar con 0 estrellas.

Acción recomendada:
1. Agregar selector de estrellas en edición móvil (mismo patrón que desktop) o acción "Calificar" para estados no viendo.
2. Mostrar estrellas en `abandonado` si `calificacion > 0`.
3. Agregar estado local `updatingCaps` que deshabilite botones mientras se guarda, o actualización optimista con cola.
4. Usar `editedData.calificacion` directo (o `??`) y permitir 0 explícito si se define como válido.
5. Resetear `rating` al cerrar/cancelar modal; decidir si se permite finalizar sin estrellas (si sí, habilitar botón con 0).
6. Evaluar agregar acción "Mover a Por Ver" en el menú; es cambio de comportamiento, confirmar con el usuario.

### P1-5. Validaciones y manejo de errores backend

Evidencia:
- `createAnime`/`updateAnime` no validan largo de `nombre` (255) ni `tipo` (50).
- `isValidRating('')` devuelve `true`; `updatedCalificacion` puede quedar `''`.
- Controladores capturan errores y devuelven siempre 500; no traducen caída de DB a 503.
- JSON malformado y 413 terminan en 500 genérico.

Acción recomendada:
1. En validaciones:
   - `nombre` no vacío y <= 255.
   - `tipo` <= 50 si se envía; normalizar a `Desconocido` si vacío.
   - `isValidRating`: aceptar `null`/`undefined`; si es string vacío convertir a `null` o rechazar según contrato; no dejar `''`.
2. Agregar helper `dbErrorResponse(res, error)` o middleware que detecte códigos de DB (`ENOTFOUND`, `ECONNREFUSED`, `PROTOCOL_CONNECTION_LOST`, etc.) y devuelva 503 con mensaje claro.
3. En error handler global:
   - `SyntaxError` de body parser → 400 JSON inválido.
   - `err.type === 'entity.too.large'` → 413.
   - CORS → 403 (ya existe).
   - DB → 503 (ya existe, pero los controladores la capturan antes).
4. Tests unitarios de las validaciones nuevas.

### P2-1. PWA

Evidencia:
- `frontend/public/manifest.json`: `"scope": "/"` y `"start_url": "."` en un project page de GitHub Pages (`/anime-tracker/`).
- El service worker solo cachea shell; las requests al backend devuelven 503 offline. El README sugiere funcionamiento offline.
- `sw-anime.js` hace `skipWaiting()` en install y el frontend ofrece recarga con `waiting`, posible carrera.
- `index.js` registra con callback `onUpdate` usando `window.confirm`.

Acción recomendada:
1. Cambiar manifest a `"start_url": "./"` y `"scope": "./"` (o `"/anime-tracker/"` si se prefiere absoluto).
2. Decidir alcance offline:
   - Mínimo: documentar que offline solo carga el shell y mostrar estado sin conexión claro.
   - Completo: cachear GET `/api/animes` y `/api/schedules` en el SW o en el cliente, con invalidación al mutar; es una funcionalidad nueva.
3. Simplificar actualización del SW: elegir una estrategia (skipWaiting inmediato o esperar confirmación) y no mezclar ambas.
4. Opcional: agregar botón "Actualizar" en la UI en vez de `window.confirm`.

### P2-2. Reproductor de música

- Recalcular posición al redimensionar y clampear para que no quede fuera de pantalla.
- Evitar scroll de la página durante drag táctil (`touch-action: none` en el handle o `preventDefault` con listener pasivo false).
- La playlist fija es decisión de producto; documentar.

### P2-3. Documentación y tests

- Actualizar `README.md`: estado real de tests (11), quitar Aiven o dejarlo como ejemplo histórico, documentar nueva DB (MySQL/TiDB), estado offline real, flujo de cuentas legacy.
- Actualizar `backend/.env.example`: puerto 3306 por defecto o ejemplo TiDB 4000, variable de zona horaria si se agrega.
- Evaluar agregar tests de integración con un mock de DB o base de test para auth/animes/import/schedules.
- Evaluar tests de frontend con React Testing Library (CRA ya tiene configuración base).

## Roadmap de nuevas funcionalidades

### Funciones básicas

- Búsqueda y descubrimiento avanzado.
- Ficha detallada de cada anime.
- Seguimiento de episodios.
- Modo sin conexión.

### Gestión de listas

- Estados predeterminados.
- Listas personalizadas y colecciones.
- Calificaciones por episodio, temporada y serie, con promedio ponderado y nota privada opcional.
- Reseñas y notas privadas.
- Importación, exportación y sincronización.

### Calendario de estrenos

- Agenda semanal y cuenta regresiva.
- Notificaciones inteligentes con deep link al servicio de streaming configurado para cada anime.
- Vista de temporada.

### Métricas y estadísticas

- Panel de actividad personal.
- Gráficos de preferencia.
- Resumen anual y metas.
- Promedios y evolución de calificaciones por temporada y episodio.

### Funciones sociales

- Perfiles personalizables: foto, biografía, portada/color, anime favorito e insignias.
- Niveles, XP y logros por actividad real (nunca comprables).
- Perfiles y seguimiento de amigos.
- Discusiones con protección anti-spoilers.
- Recomendaciones y clubes.

### Personalización y extras

- Apariencia y accesibilidad.
- Widgets para pantalla de inicio.
- Recomendaciones personalizadas e idioma.

### Monetización y suscripciones

- Anuncios no intrusivos con límites de frecuencia y feature flag global.
- Plan Premium sin anuncios y con cosmética/estadísticas avanzadas.
- Gestión de suscripción, cancelación y facturación mediante proveedor externo.

## Diseño de nuevas funcionalidades solicitadas

Estas funciones son posteriores a los fixes P0/P1 del plan base. Cada una debe implementarse con migraciones aditivas, feature flags y pruebas antes de habilitarla en producción.

### 1. Calificaciones por episodio y temporada

Objetivo:
- Conservar `animes.calificacion` como calificación general de la serie.
- Permitir calificar temporadas y episodios por separado, sin obligar a calificar para marcar capítulos como vistos.

Alcance MVP:
- Calificación de 1 a 5 estrellas (mismo criterio que la UI actual) para temporadas y episodios vistos.
- "Sin calificar" se representa con `null`; no se usa 0 como ausencia de nota.
- La calificación de temporada es independiente; el promedio de episodios se muestra como referencia, pero no sobrescribe automáticamente la nota de temporada.
- La calificación general sigue siendo editable. Si está vacía, se puede sugerir el promedio ponderado de temporadas/episodios, pero el usuario decide si guardarlo.
- Mientras el modelo actual solo guarda `capitulos_vistos` como contador, permitir calificar episodios dentro del rango 1..N y mostrarlos como "vistos". Al normalizar episodios, validar contra el progreso real.

Modelo de datos propuesto (migración aditiva):
- `anime_seasons`: `id`, `anime_id`, `numero`, `titulo`, `fecha_estreno`, `portada_url`, UNIQUE(`anime_id`, `numero`).
- `anime_episodes`: `id`, `anime_id`, `temporada`, `numero`, `titulo`, `fecha_emision`, UNIQUE(`anime_id`, `temporada`, `numero`).
- `season_ratings`: `id`, `user_id`, `anime_id`, `temporada`, `puntuacion` TINYINT 1-5, `nota` VARCHAR(500) NULL, timestamps, UNIQUE(`user_id`, `anime_id`, `temporada`).
- `episode_ratings`: `id`, `user_id`, `anime_id`, `temporada`, `episodio`, `puntuacion` TINYINT 1-5, `nota` VARCHAR(500) NULL, timestamps, UNIQUE(`user_id`, `anime_id`, `temporada`, `episodio`).
- Para el MVP se pueden usar `temporada`/`episodio` numéricos sin crear todavía el catálogo completo de episodios; `anime_seasons`/`anime_episodes` se agregan cuando se necesiten títulos, fechas y catálogo. Luego migrar el contador actual de capítulos sin pérdida.
- Claves foráneas con `ON DELETE CASCADE` para `anime_id` y `user_id`; validar usuario dueño del anime y rangos permitidos de temporada/episodio.

API y UI:
- `GET /api/animes/:id/ratings`: devuelve rating general, ratings de temporadas/episodios del usuario y promedios agregados.
- `PUT /api/animes/:id/seasons/:temporada/rating`: upsert de calificación y nota de temporada.
- `PUT /api/animes/:id/seasons/:temporada/episodes/:episodio/rating`: upsert de calificación y nota de episodio.
- `DELETE` sobre las mismas rutas para quitar una calificación, o `PUT` con `puntuacion: null` si se unifica el contrato.
- UI: detalle expandible del anime con acordeón de temporadas y episodios; selector de estrellas por temporada y por episodio; acción rápida opcional al marcar un episodio como visto; en mobile, mismas acciones sin popups invasivos.
- Estadísticas: promedio por temporada, episodios mejor/peor calificados y cantidad de calificaciones. No esconder datos básicos si el usuario no califica.

Criterios de aceptación:
- Calificar una temporada y un episodio persiste tras recargar y se muestra correctamente en desktop y mobile.
- Cambiar o quitar una nota no afecta el progreso de capítulos ni la calificación general.
- Un usuario no puede leer ni modificar ratings de otro usuario.
- Los promedios se calculan solo sobre ratings existentes y se muestran como "sin datos" cuando no hay ninguno.
- Tests unitarios/integración de validación de rango, permisos, unicidad y borrado en cascada.

### 2. Notificaciones con redirección al servicio de streaming

Objetivo:
- Al tocar una notificación de nuevo episodio, abrir directamente el servicio donde el usuario está viendo ese anime.
- Si no hay servicio configurado, abrir la ficha del anime en la app para que el usuario lo elija.

Modelo de datos:
- `streaming_services` (catálogo configurable): `id`, `slug`, `nombre`, `base_url`, `icono_url`, `activo`.
- Preferencia de visualización por anime: `user_anime_streaming` con `user_id`, `anime_id`, `service_slug` (o `service_id`), `url_directa` NULL, `es_predeterminado`, timestamps, UNIQUE(`user_id`, `anime_id`, `service_slug`).
- Si los animes ya son por usuario y se decide un único destino por anime, se puede simplificar a `streaming_service` + `streaming_url` en el anime. La tabla separada permite cambiar de servicio sin perder historial y prepara el caso de animes compartidos.
- `url_directa` acepta solo `https://` (máximo 2048 caracteres), sin `javascript:`, `data:`, `file:` ni credenciales embebidas. Si no se carga URL directa, usar la URL base/búsqueda configurada del servicio; si el servicio no está en el catálogo, pedir URL directa.

Flujo:
1. En la ficha/edición del anime, sección "¿Dónde lo estás viendo?", elegir servicio y opcionalmente pegar la URL directa de la serie o del episodio.
2. El scheduler, al notificar un estreno de un anime en `viendo`, hace join con la preferencia de streaming y arma el payload con `animeId`, `animeNombre`, `episodio`, `serviceName`, `targetUrl` y `appUrl`.
3. Si hay `targetUrl`, el click abre esa URL. Si falta o es inválida, el payload lleva `appUrl` de la ficha del anime y un flag `needsStreamingSetup` para mostrar el prompt en la app.
4. `frontend/public/sw-anime.js`, en `notificationclick`, cierra la notificación, sanitiza `data.targetUrl` (solo https, fallback a `appUrl`) y enfoca una pestaña existente o abre una nueva con `clients.openWindow`. Las notificaciones internas de la app usan el mismo destino.
5. El payload Web Push no incluye tokens, emails ni secretos y debe quedar por debajo del límite del protocolo (unos 4 KB).

Seguridad y bordes:
- No hacer redirects abiertos en backend; el service worker navega directamente al destino sanitizado.
- Si el anime fue eliminado o el link ya no es válido, caer siempre a la app, nunca a una pantalla en blanco.
- Validar la URL también al guardarla en backend; mostrar el dominio antes de guardar una URL personalizada.
- Documentar que un link web no abre automáticamente una app nativa; deep links nativos (app links) quedan para una fase posterior.

Criterios de aceptación:
- Con servicio y URL configurados, tocar la push de estreno abre el servicio en el navegador (o enfoca su pestaña).
- Sin servicio configurado, abre la ficha del anime en la app y permite elegir uno.
- Un intento de guardar `javascript:alert(1)` es rechazado y nunca llega al service worker.
- Tests manuales en Chrome Android/desktop con push real y prueba unitaria/mock de `notificationclick` para sanitización y fallback.

### 3. Perfiles personalizables, foto, niveles y logros

Objetivo:
- Convertir el perfil en un espacio personalizable sin volverlo una red social compleja en la primera iteración.
- Dar progreso y reconocimiento por actividad real, nunca por pagar.

Alcance:
- Foto de perfil con fallback a iniciales y color.
- Biografía corta (máximo 160 caracteres), color/portada de perfil, anime favorito e insignia destacada.
- Nivel, XP, barra de progreso y vitrina de logros.
- Privacidad configurable: perfil visible solo para el usuario o público; la exposición pública queda detrás de feature flag hasta tener moderación/reportes.
- La personalización cosmética puede tener opciones Premium, pero el nivel/XP siempre se gana usando la app.

Modelo de datos:
- `user_profiles`: `user_id` único, `bio`, `avatar_url`, `banner_color`, `favorite_anime_id`, `pinned_achievement`, `visibility`, timestamps.
- `user_stats`: `user_id` único, `xp`, `level`, `episodes_watched`, `animes_completed`, `current_streak`, `longest_streak`, `updated_at`. Los contadores se actualizan de forma transaccional; `xp`/`level` se pueden recalcular desde eventos.
- `xp_events`: `id`, `user_id`, `event_type`, `entity_type`, `entity_id`, `xp`, `created_at`, UNIQUE(`user_id`, `event_type`, `entity_type`, `entity_id`) para idempotencia.
- `achievements`: catálogo en código o tabla (`code`, `nombre`, `descripcion`, `icono`, `xp_reward`).
- `user_achievements`: `user_id`, `achievement_code`, `unlocked_at`, UNIQUE(`user_id`, `achievement_code`).

Reglas de XP y niveles:
- Propuesta inicial: crear anime +5, marcar episodio visto +1 (tope 20 XP/día), completar temporada +15, completar anime +20, primera calificación de una entidad +1, reseña/nota +3, completar perfil +5.
- Importaciones masivas y pagos/suscripciones no otorgan XP. No se puede comprar XP, niveles ni ventajas de ranking.
- Formula simple y visible: `nivel = 1 + floor(sqrt(xp / 100))`; por ejemplo 0 XP = nivel 1, 100 XP = nivel 2, 400 XP = nivel 3. Los umbrales deben quedar en un solo módulo configurable.
- XP y logros se otorgan en backend mediante eventos idempotentes, con topes diarios y sin doble conteo al editar/eliminar/volver a importar. Ejemplos de logros: primer anime, 100 episodios vistos, 10 animes completados, 25 calificaciones, perfil completo, racha de 30 días.
- Mostrar en el perfil: nivel, progreso al siguiente nivel, logros desbloqueados/bloqueados y fecha de desbloqueo. No mostrar datos privados de otros usuarios.

Foto de perfil:
- Flujo: elegir archivo, recortar a cuadrado, comprimir en cliente a 512x512 WebP/JPEG de calidad ~80 (máximo 1 MB) y subir.
- Validar en servidor MIME real (magic bytes), dimensiones, tamaño máximo (por ejemplo 2 MB) y extensión. Nunca confiar solo en el MIME del navegador.
- Almacenamiento recomendado: Firebase Storage (ya hay Firebase Auth), ruta `avatars/{firebaseUid}/avatar-{timestamp}.webp`, con reglas de lectura/escritura por UID; guardar en MySQL solo la URL/ruta canónica. Si no se usa Firebase Storage, usar un storage de objetos persistente (S3/Cloudinary); el disco de Render es efímero y no sirve.
- Borrar la foto anterior al reemplazarla y borrar la actual al eliminar la cuenta. Limpiar EXIF al recomprimir y mostrar fallback de iniciales si falla la carga.
- UI: ampliar `ProfileModal` con pestañas "Perfil", "Personalización", "Logros" y "Configuración", o crear una pantalla de perfil dedicada si el modal queda chico. Reutilizar componentes `Avatar`, `LevelBadge` y `ProfileHeader` en el dropdown de usuario.

Criterios de aceptación:
- Subir una foto válida la muestra en el perfil y en el menú tras recargar; un archivo inválido o demasiado grande muestra error claro.
- Reemplazar/eliminar la foto no deja archivos huérfanos en storage (o quedan en cola de limpieza).
- Marcar episodios/completar animes suma XP una sola vez; recargar o reintentar no duplica eventos.
- Alcanzar el umbral sube de nivel y desbloquea los logros correspondientes; borrar/editar animes no permite farmear XP.
- La cuenta eliminada también elimina perfil, stats, logros y avatar.

### 4. Publicidad no intrusiva y suscripciones

Objetivo:
- Monetizar sin degradar la experiencia: el plan gratuito mantiene todas las funciones principales de seguimiento y el Premium elimina publicidad y agrega extras cosméticos/estadísticas avanzadas.
- La publicidad es opcional a nivel de configuración y debe poder apagarse globalmente en cualquier momento.

Reglas de producto:
- No usar popups, interstitials, videos con autoplay/sonido, descargas forzadas ni anuncios que tapen la navegación inferior mobile o el reproductor.
- Máximo un bloque publicitario visible a la vez. En la primera versión, solo en Dashboard y Estadísticas.
- Límites iniciales configurables: máximo 2 impresiones por sesión, cooldown de 10 minutos entre impresiones y ningún anuncio en login, registro, recuperación de contraseña, checkout, edición de perfil ni modales críticos.
- Premium y prueba activa no ven anuncios ni disparan requests a la red publicitaria.
- Nunca vender XP, niveles, rankings, exportación de datos ni funciones básicas de seguimiento. La suscripción es por comodidad y cosmética, no pay-to-win.
- Anuncios apagados por defecto hasta tener feature flag, consentimiento y política de privacidad listos.

Arquitectura de anuncios:
- Config pública `GET /api/config/public` con `ads: { enabled, slots, maxImpressionsPerSession, cooldownSeconds, consentRequired }`; nunca devolver tokens ni datos personales.
- Componente `AdSlot` con carga diferida después del contenido principal, altura reservada para evitar CLS, `IntersectionObserver` para impresión visible, etiqueta clara "Publicidad" y render nulo cuando `ads.enabled` es false, el usuario es Premium, está offline o no hay consentimiento.
- Estrategia recomendada por etapas:
  1. Empezar con anuncios propios/casas de sponsors (campañas con imagen, link, fechas, peso y activo) para controlar frecuencia, peso y privacidad sin sumar rastreadores.
  2. Si el volumen lo justifica, evaluar una red externa (por ejemplo AdSense u otra) solo con consentimiento, iframe sandbox, CSP ajustada, sin acceso al token de la app y midiendo impacto de rendimiento. La red externa no debe poder personalizar anuncios sin opt-in.
- Medición mínima y agregada de impresiones/clics; no compartir datos de usuario con terceros sin consentimiento. Incluir política de privacidad, de cookies y gestor de consentimiento; revisar Ley 25.326 (Argentina) y GDPR si hubiera usuarios de la UE.
- Feature flags y límites guardados en backend (`app_settings` o env) para apagar anuncios de emergencia sin redeploy.

Suscripciones:
- Planes: Gratis y Premium mensual/anual; precios, moneda, impuestos y prueba gratuita de 7 días (opcional) configurables en backend, nunca hardcodeados en frontend.
- Beneficios Premium propuestos: sin anuncios, más opciones de personalización de perfil (portada/color/insignias cosméticas), estadísticas avanzadas y acceso anticipado a funciones nuevas. Exportar datos y funciones básicas siempre gratis.
- Proveedor: implementar una interfaz `BillingProvider` y comenzar con un solo proveedor. Decisión sugerida: Mercado Pago Suscripciones para Argentina o Stripe Billing para internacional; usar checkout/suscripción hosteada para que los datos de tarjeta nunca pasen por el backend propio.
- Modelo: `plans` (`code`, `nombre`, `precio`, `moneda`, `intervalo`, `trial_days`, `activo`), `subscriptions` (`user_id`, `provider`, `provider_customer_id`, `provider_subscription_id`, `plan_code`, `status`, `current_period_start`, `current_period_end`, `cancel_at_period_end`, timestamps), `billing_events` (`provider`, `provider_event_id` único, `payload_hash`, `processed_at`) y log de auditoría.
- Flujo: `POST /api/billing/checkout` con `plan_code` (el backend resuelve precio y crea la sesión), `POST /api/billing/portal` para gestionar/cancelar, webhook del proveedor para activar/renovar/cancelar y `GET /api/billing/me` para exponer el estado. Agregar `is_premium` en `/auth/me` y revalidar al volver del checkout, sin confiar en parámetros de la URL.
- Estados y derechos: `trialing`/`active` dan Premium; `past_due` tiene período de gracia configurable (por ejemplo 3 días); `canceled` mantiene acceso hasta `current_period_end`; `expired` revoca Premium. Los webhooks deben ser idempotentes, verificar firma y procesarse con raw body antes de cualquier middleware que consuma el cuerpo.
- Seguridad: no guardar datos de tarjeta, validar firma de webhook, rate limit en checkout/portal, no confiar en precios del cliente y verificar entitlement también en endpoints Premium (no solo ocultar UI). Probar en modo sandbox y con eventos duplicados.
- Gating de anuncios: `mostrarAnuncios = ads.enabled && !user.isPremium && !trialActivo`. La lógica debe ser centralizada en un hook/contexto, no repetida por componente.
- Legal y operación: términos y condiciones, política de reembolsos/cancelación, facturación/impuestos según proveedor, correos de recibo, soporte para disputas y proceso de reembolso manual documentado.

Criterios de aceptación:
- Con anuncios activos, un usuario gratis ve como máximo un bloque por página, dos impresiones por sesión y respeta el cooldown; nunca ve popups ni anuncios en checkout o modales críticos.
- Premium y trial activo no ven anuncios ni se cargan recursos de anuncios; al cancelar, siguen sin anuncios hasta el fin del período.
- Con `ads.enabled = false` no se renderiza ningún hueco ni se hace ninguna request publicitaria.
- Upgrade activa Premium tras el webhook (y tras recargar); pago fallido aplica gracia y luego revoca; webhook duplicado no duplica eventos ni extiende el período.
- No se puede manipular el precio desde el cliente; el acceso Premium se valida en backend.
- Exportar datos y usar seguimiento básico siguen funcionando en el plan gratuito.

Decisiones tomadas e implementadas:
- Escala de calificación: **1-5 entero**.
- Streaming: **servicio del catálogo + URL https manual**, una fuente preferida por anime.
- Avatares: **sin Firebase Storage por ahora**; URL https validada y perfil privado por defecto.
- Perfiles públicos: disponibles solo si el usuario activa la opción (privado por defecto).
- Pagos: **integración Stripe implementada**, con flags apagados por defecto (`BILLING_ENABLED=false`); faltan credenciales sandbox, definición de precios/trial/reembolsos y validación E2E antes de habilitar cobros reales.
- Anuncios: **apagados por defecto** (`ADS_ENABLED=false`), sin red publicitaria ni consentimiento implementado aún.

Decisiones aún abiertas para habilitar monetización/storage:
- Proveedor de pagos, precios, moneda, prueba gratuita y política de reembolsos.
- Almacenamiento persistente para avatares si se quiere subida de archivos.
- Red publicitaria o anuncios propios, consentimiento y límites de frecuencia.

## Plan de ejecución por fases

### Fase 0: preparación

1. Revisar y commitear los 4 archivos modificados actuales (cambios de resiliencia) o integrarlos al primer commit de fixes.
2. Confirmar:
   - Si existen usuarios/animes legacy que recuperar (decide P0-4).
   - Si la nueva DB es MySQL o TiDB y si soporta las tablas/FK actuales (TiDB >= 6.6 soporta FK; verificar que la versión/config los aplique).
   - Si las notificaciones deben desactivarse al cerrar sesión (recomendado sí).
3. Crear rama de trabajo, por ejemplo `fix/auditoria`.

### Fase 1: autenticación y cuentas (P0) — completada (`dd945dc3`)

Orden sugerido:
1. P0-3: separar verificación Firebase de DB en `authMiddleware.js`.
2. P0-2: `changeUsername` sin dependencia obligatoria de `JWT_SECRET`; manejo de legacy sin secreto.
3. P0-1: sincronizar username en registro; tests/manual.
4. P0-5: `hasPassword` en `/auth/me`, campo contraseña en `ProfileModal`, reordenar borrado.
5. P0-4: implementar la opción acordada (A o B) para legacy.
6. Tests unitarios y build.

Checklist de verificación Fase 1:
- Registro nuevo con username elegido; recargar y verlo igual.
- Cambio de username con `JWT_SECRET` ausente y presente.
- DB apagada: request autenticada da 503 sin logout; al volver DB sigue funcionando.
- Login Google, email/contraseña, forgot password.
- Eliminar cuenta solo Firebase y cuenta híbrida.
- Si hay legacy: probar recuperación por la opción elegida.

### Fase 2: notificaciones y calendario (P1-1) — completada (`dd945dc3`)

1. Toggle `notification_enabled` en `ScheduleCalendar` usando `scheduleAPI.update`.
2. Filtrar `a.estado = 'viendo'` en scheduler.
3. Limpiar suscripción al logout.
4. Mostrar error de carga del calendario fuera del modal + Reintentar.
5. Formatear hora y revisar logs del scheduler.
6. Probar push en dispositivo real/HTTPS.

### Fase 3: importación y portadas (P1-2, P1-3) — completada (`dd945dc3`)

1. Subir límite JSON y manejo 413/400.
2. Mejorar parser TSV y aceptar archivo TSV/TXT.
3. Mostrar errores de importación en modal.
4. Eliminar botón manual de portadas y actualizar/validar portada automáticamente al crear o modificar animes, con fallback AniList/Jikan y concurrencia limitada.
5. Tests unitarios.

### Fase 4: UX móvil, validaciones y backend (P1-4, P1-5) — completada (`dd945dc3`)

1. Edición móvil con rating; estrellas en abandonados.
2. Protección de clicks rápidos de capítulos.
3. Rating 0/cancelación de modal.
4. Validaciones de longitud/rating.
5. Helper de errores DB → 503; error handler para 400/413.
6. Opcional: acción "Mover a Por Ver".

### Fase 5: PWA, música, documentación y tests (P2) — completada (`dd945dc3`, extra PWA/tests en `2cae894d`/`22384856`)

1. Manifest scope/start_url.
2. Decidir offline shell vs datos.
3. Estrategia única de actualización SW.
4. Ajustes de MusicPlayer.
5. README, `.env.example`, tests de integración/componentes.

### Fase 6: deploy y prueba E2E — parcial: frontend desplegado, backend Render pendiente

1. Commit y push a `main` (dispara GitHub Pages y Render si está conectado).
2. Verificar `/ping` y `/health` en Render; `/health` debe dar 200 con DB lista.
3. Probar en producción:
   - Registro/login/logout/Google/reset.
   - Crear/editar/eliminar anime; capítulos; estados; rating; filtros; estadísticas.
   - Importar `imports/animes.json`; importar TSV; reemplazar.
   - Calendario: crear, toggle notificación, eliminar; push real.
   - Perfil: cambiar username; eliminar cuenta.
   - PWA: instalar, abrir offline (según alcance definido).
   - Música.
4. Revisar logs de Render durante las pruebas.

### Fase 7: calificaciones y notificaciones con streaming — completada (`faa978c9`)

1. Crear migraciones aditivas de temporadas/episodios (si se necesita catálogo) y ratings; mantener `animes.calificacion` como nota general.
2. Implementar endpoints de rating de temporada/episodio con permisos, validación y tests de unicidad/rango/cascada.
3. Agregar UI de calificación por temporada/episodio en detalle/card, con acción rápida móvil y estados vacíos claros.
4. Agregar catálogo `streaming_services` y preferencia por anime; UI "¿Dónde lo estás viendo?" con validación https.
5. Extender scheduler y payload push con `targetUrl`/fallback; actualizar `sw-anime.js` y notificaciones in-app.
6. Probar push real y click en Android/desktop; verificar fallback sin servicio y rechazo de URLs inválidas.

### Fase 8: perfiles, foto, niveles y logros — completada (`86fea93a`; avatar por URL, sin Storage)

1. Migración de `user_profiles`, `user_stats`, `xp_events`, `achievements` y `user_achievements`.
2. Implementar servicio de XP/logros idempotente con topes diarios y tests; definir fórmula de niveles y catálogo inicial de logros.
3. Configurar Firebase Storage (o storage de objetos), reglas de acceso, compresión/recorte y validación de avatar en servidor.
4. Ampliar perfil/Configuración con pestañas o pantalla dedicada: foto, bio, portada/color, favorito, logros y progreso de nivel.
5. Definir privacidad (privado por defecto), sanitizar textos, borrar avatar y datos de gamificación al eliminar cuenta.
6. Probar reemplazo/borrado de avatar, anti-farmeo de XP y visualización mobile.

Nota: la subida de archivos con Firebase Storage quedó fuera de esta iteración; se implementó avatar por URL https validada y borrado de datos por cascada.

### Fase 9: suscripciones y publicidad — completada con flags apagados (`86fea93a`)

1. Decidir proveedor, planes, precios, moneda, prueba gratuita y política de reembolsos.
2. Crear tablas de planes/suscripciones/eventos y `BillingProvider`; implementar checkout, portal y webhook idempotente con verificación de firma.
3. Exponer entitlement Premium en `/auth/me` y `/api/billing/me`; agregar UI de upgrade/gestión y validar acceso Premium en backend.
4. Probar en sandbox upgrade, renovación, pago fallido con gracia, cancelación al fin de período y webhooks duplicados.
5. Implementar config de anuncios apagada por defecto, `AdSlot` con límites de frecuencia, consentimiento y anuncios propios/campañas.
6. Preparar términos, privacidad, cookies/consentimiento y documentación; habilitar anuncios primero en staging.
7. Verificar que gratis conserve funciones básicas/exportación, Premium no cargue anuncios y `ads.enabled=false` no deje huecos ni requests.

Nota: se implementó el modelo, la UI con entitlements/planes seed y la integración Stripe (Checkout, portal y webhook firmado idempotente); pagos y anuncios siguen apagados por defecto hasta configurar credenciales, validar sandbox y definir precios/legal.

## Archivos clave a tocar

- `backend/middleware/authMiddleware.js`: separar Firebase/DB, 503; vínculo legacy.
- `backend/controllers/authController.js`: `changeUsername`, `deleteAccount`, `getMe` con `hasPassword`; opcional custom token legacy.
- `backend/controllers/animeController.js`: validaciones, `refreshCovers` con fallback.
- `backend/jobs/notificationScheduler.js`: filtro de estado, logs/dedupe.
- `backend/routes/pushRoutes.js`: sin cambios salvo que se desasocie al logout.
- `backend/server.js`: límite JSON, error handler 400/413/503.
- `backend/utils/validation.js`: longitudes, rating vacío.
- `frontend/src/hooks/useAuth.js`: registro con username; logout con push.
- `frontend/src/App.js`: manejo de sesión/errores si cambia flujo legacy.
- `frontend/src/components/ProfileModal.jsx`: `hasPassword`.
- `frontend/src/components/ImportAnimeModal.jsx`: parser TSV, archivos, errores.
- `frontend/src/components/ScheduleCalendar.jsx`: toggle notificaciones, error de carga, formato hora.
- `frontend/src/components/AnimeCard.jsx`: edición móvil rating, estrellas abandonado, race de capítulos, rating 0.
- `frontend/src/components/NotificationButton.jsx`: desuscripción en logout.
- `frontend/src/services/api.js`: sin cambios funcionales obligatorios; revisar timeout de body.
- `frontend/public/manifest.json` y `frontend/public/sw-anime.js`: scope y actualización.
- `README.md` y `backend/.env.example`: documentación.

### Archivos estimados para las nuevas funciones

- `backend/controllers/ratingController.js` (nuevo): ratings de temporada/episodio y agregados.
- `backend/controllers/profileController.js` (nuevo): perfil, avatar y preferencias de privacidad.
- `backend/controllers/billingController.js` (nuevo): planes, checkout, portal, webhook y entitlement.
- `backend/services/billingProvider.js`, `backend/services/entitlements.js` (nuevos): proveedor de pagos y cálculo de Premium.
- `backend/services/xpService.js`, `backend/services/achievementsService.js` (nuevos): XP, niveles y logros idempotentes.
- `backend/controllers/animeController.js`: preferencia de streaming y links por anime.
- `backend/jobs/notificationScheduler.js`: payload con targetUrl/servicio y fallback.
- `frontend/src/components/RatingControls.jsx`, `frontend/src/components/EpisodeRatingList.jsx` (nuevos): calificaciones granulares.
- `frontend/src/components/AvatarUploader.jsx`, `frontend/src/components/LevelBadge.jsx`, `frontend/src/components/ProfilePage.jsx` o pestañas en `ProfileModal.jsx` (nuevos/ampliados).
- `frontend/src/components/AdSlot.jsx`, `frontend/src/components/PremiumModal.jsx` (nuevos): publicidad limitada y flujo de suscripción.
- `frontend/src/hooks/useEntitlements.js` (nuevo): estado Premium/ads centralizado.
- `frontend/public/sw-anime.js`: `notificationclick` con deep link sanitizado al servicio.
- `frontend/src/components/NotificationButton.jsx`: notificaciones in-app con mismo destino que push.
- `frontend/src/components/NotificationBell.jsx`: campanita de notificaciones sociales, polling y contador de no leídas.
- `frontend/src/components/StreamingSourceSelector.jsx` (nuevo): elegir servicio/URL por anime.
- Migraciones DDL nuevas para tablas de ratings, perfiles/XP, streaming y billing; actualizar `README.md` y variables de entorno del proveedor de pagos/Storage.

## Comandos de verificación

```bash
npm --prefix backend test
cd frontend && CI=true node node_modules/react-scripts/bin/react-scripts.js test --watchAll=false
cd frontend && CI=false node node_modules/react-scripts/bin/react-scripts.js build
# Si el script npm funciona en tu entorno:
# npm --prefix frontend run build
```

Verificación manual mínima:
- `GET https://anime-tracker-yape.onrender.com/ping`
- `GET https://anime-tracker-yape.onrender.com/health`
- Flujo completo en `https://malenasein.github.io/anime-tracker/`

## Riesgos y notas

- No probar cambios de auth/borrado de cuenta directamente contra datos de producción; usar una cuenta de prueba.
- Antes de cambiar la DB o migrar esquema, hacer backup.
- El backend de Render había tomado `e57030fc`; verificar el deploy de `cbada9ee` y del commit de Mercado Pago. Configurar las variables `MERCADOPAGO_*` o `STRIPE_*` en Render para habilitar cobros (hoy apagados).
- El build local falló con el script `npm run build` por permisos de `node_modules/.bin/react-scripts`; usar el comando con `node` directo o reinstalar dependencias. En CI el workflow hace `rm -rf node_modules && npm install`, por lo que no debería repetirse.
- Se eligió la **Opción A** para legacy (verificación de email en Firebase); no se requieren custom tokens de Firebase Admin para ese flujo.
- Las nuevas funciones ya crean/verifican tablas al iniciar; antes de desplegar en producción hacer backup de DB y confirmar que se aplicaron las migraciones aditivas. Para monetización se requiere sandbox de Mercado Pago (o Stripe solo con entidad no argentina); para avatares con archivos, configurar Storage.
- No habilitar anuncios ni cobros reales sin términos, política de privacidad/cookies, consentimiento y revisión de impuestos/reembolsos; mantener feature flags apagados por defecto.
- Los scripts de terceros (red publicitaria o checkout) pueden afectar rendimiento/seguridad de la PWA: cargarlos con consentimiento, iframe sandbox/CSP cuando aplique y medir impacto antes de escala.

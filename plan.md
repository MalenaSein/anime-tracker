# Plan de auditoría y correcciones — Anime Tracker

Fecha: 2026-12-25.
Alcance: revisión completa de `backend/` y `frontend/src/`, esquema de base de datos, tests unitarios y de componentes, build de producción y estado de deploy. No se ejecutaron pruebas E2E contra la base de datos de producción ni pagos reales.

Este documento reemplaza la versión anterior. Es un inventario vivo de: funcionalidades **completas**, funcionalidades **a medio terminar**, **bugs encontrados**, deuda técnica, cobertura de tests y roadmap.

---

## 1. Estado actual verificado

| Ítem | Estado |
| --- | --- |
| Tests backend | **142/142 pasan** (`npm --prefix backend test`) |
| Tests frontend | **27/27 pasan**, 10 suites (`CI=true node node_modules/react-scripts/bin/react-scripts.js test --watchAll=false`) |
| Build local | OK — `main.40cbbcfd.js` + `main.262e878f.css` |
| Build en CI | OK — `main.e6545d2e.js` + `main.46c47b98.css` |
| GitHub Pages | Sirve `main.e6545d2e.js` del commit `bf49a1af` |
| Render `/health` | **200**, `db.ready: true`, commit `5d8e0a19` |
| Rama | `main` con Fases A y B commiteadas |

**Deploy de Render atrasado**: producción corre `5d8e0a19` (chat/publicaciones de clubes). Quedan pendientes de deploy: `1734356f`, `565594f8`, `afc7c170`, `c1ec1ca4`, `bf49a1af`, `3885a9f5` y los commits de las Fases A y B.

**Archivos de importación versionados:**
- `imports/animes.csv`
- `imports/animes-import.json`

Se incorporaron al repositorio junto con las Fases A y B. `imports/animes-import.json` es idéntico a `imports/animes.json` (ya versionado).

**Stack:** React 18 (CRA 5) + Firebase Auth + PWA (SW solo shell) en el frontend; Node 20 + Express 4 + MySQL/TiDB + Firebase Admin + Web Push en el backend. Deploy: Pages (frontend) y Render (backend).

---

## 1.1 Estado de ejecución (Fases A y B completadas)

### Fase A — Correctitud y bugs ✅

1. **Editar animes en `por_ver`** — `AnimeCard.jsx` (`canEdit` incluye `por_ver`).
2. **Finalizar sin calificación** — permitido; el botón pasa a "Finalizar sin calificar" con `calificacion: 0`.
3. **Componentes anidados de `ScheduleCalendar`** — extraídos a nivel de módulo (`ScheduleItemComponent`, `MobileCalendar`, `DesktopCalendar`, `CellContent`, `AddScheduleModal`); se eliminó el remount por render y el prop muerto `onUpdateSchedule`.
4. **Carrera al cambiar de club + polling del chat** — `ClubsPage.jsx` con token de request (`clubRequestRef`) y merge de mensajes optimistas (`pendingMessagesRef`/`applyMessages`).
5. **Polling de `NotificationBell`** — `pendingReadRef` evita revertir el estado optimista "leída".
6. **Cleanup de `setTimeout`** — `ProfileModal`, `AnimeDetailsModal`, `SocialModal`; colores de hover corregidos en `AddAnimeModal` y `SeasonModal`.
7. **Tests de regresión** — `AnimeCard.test.js`, `ScheduleCalendar.test.js`, casos de polling en `NotificationBell.test.js`.

### Fase B — Features a medias ✅

1. **Edición completa de horarios** — `PUT /api/schedules/:id` acepta `anime_id/day/hour/minute/notification_enabled`; modal de edición en `ScheduleCalendar`.
2. **Géneros persistidos y auto-completados** — `imageService.obtenerDatosAnime()` (AniList/Jikan); se guardan en crear/editar/importar y se completan en `refresh-covers`; editables en `AnimeCard` y visibles en la ficha.
3. **UI de perfil público** — `PublicProfileModal.jsx` con enlace "Perfil" desde amigos, solicitudes y búsqueda.
4. **Búsqueda server-side de clubes** — `ClubsPage` con debounce llama a `GET /api/clubs?q=`.
5. **`user_stats` ampliado + logros** — `episodes_watched`, `animes_completed`, `current_streak`, `longest_streak`, `last_activity_date`; racha y logros nuevos (`ten_completed`, `ratings_25`, `episodes_100`, `profile_complete`, `streak_30`).
6. **Paginación** — notificaciones por cursor (`before`/`nextCursor`) y clubes por `limit`/`offset`.
7. **Columnas legacy de recuperación** — eliminadas de `usuarios` (creación + `DROP COLUMN` en migración).

**Extras:** `markRead` responde `404` si la notificación no existe.

**Tests de la Fase B:** `scheduleController.test.js`, `PublicProfileModal.test.js` y casos añadidos en `animeCovers`, `animeImport`, `profileXp`, `notifications`, `ClubsPage`, `ScheduleCalendar` y `NotificationBell`.

---

## 1.2 Estado de ejecución (Fases C y D completadas)

### Fase C — Pagos e idempotencia ✅ (código)

1. **Idempotencia de suscripciones** — `subscriptions` ahora tiene `UNIQUE (provider, provider_subscription_id)` (`backend/initDatabase.js`) y el upsert de ambos proveedores es un `INSERT ... ON DUPLICATE KEY UPDATE` atómico que **no reasigna `user_id`** (`mercadoPagoProvider.js`, `stripeProvider.js`).
2. **Validación de `external_reference`** — antes de insertar se valida que el usuario exista (`SELECT id FROM usuarios`); si no, se registra el evento y se omite la suscripción (evita `ER_NO_REFERENCED_ROW` → 503 → reintentos de MP).
3. **Firma de Mercado Pago** — el `data.id` firmado ya no cae en `query.id` (id de notificación), evitando fallos de verificación.
4. **Pago único** — `payment`/`merchant_order` se registran en `billing_events` (auditoría); desde §12.6 también resuelven la suscripción asociada y activan Premium si corresponde.
5. **Pendiente operativo:** prueba E2E en sandbox de MP y definición de precios/trial/reembolsos/términos (Fase E).

### Fase D — Seguridad e infraestructura ✅ (código)

1. **`/health` endurecido** — solo expone `status`, `commit`, `uptime`, `db.ready`/`db.initializing`; ya no filtra `missingEnv`, `lastError` (con `DB_HOST`), `attempts` ni `lastAttemptAt` (`backend/server.js`).
2. **Rate limits específicos** — `/api/animes/import` (20/15 min), `/api/animes/refresh-covers` (10/15 min) y `/api/billing/webhook` (120/min) además del límite global.
3. **Idempotencia del scheduler push** — nueva tabla `schedule_notifications` con `UNIQUE (schedule_id, scheduled_for)`; cada ocurrencia se **reclama antes de enviar**, de modo que reinicios o múltiples instancias no reenvían. Se agregó guard de solapamiento (`isRunning`) (`backend/jobs/notificationScheduler.js`).
4. **Suscripciones push por usuario** — la unicidad pasa de `endpoint` global a `(user_id, endpoint)`; se valida el endpoint (https, ≤500 chars) y el upsert ya no reasigna `user_id` (`pushNotificationService.js`, `initDatabase.js`, `pushRoutes.js`).
5. **Privacidad de clubes** — `GET /api/clubs/:id` solo devuelve la lista de miembros si el solicitante pertenece al club; al resto le responde `members: []` + `membersRestricted: true` (`socialController.getClub`).
6. **`email` en auth legacy** — el JWT legacy y el `authMiddleware` ahora incluyen/completan `email`, reparando el checkout Premium para usuarios legacy.
7. **Validación `toInteger`** — rechaza booleanos y cadenas vacías (evita que `day: ''` se interprete como lunes).
8. **Documentado** `DB_RETRY_MS` en `.env.example` (y `DB_SSL_STRICT` recomendado en producción).

**Tests de las Fases C y D:** `scheduler.test.js` (idempotencia y dedupe en DB), `pushSubscription.test.js` (validación/upsert), casos de `external_reference` inexistente y activación Premium desde `payment`/`external_reference` en `mercadoPagoWebhook.test.js`, usuario inexistente en `billingProvider.test.js`, privacidad de miembros en `clubCommunity.test.js` y `toInteger` en `validation.test.js`.

---

## 1.3 Estado de ejecución (deuda menor de §5 cerrada)

Se cerraron los ítems abiertos ⏳ de §5 (bugs y deuda menor) **sin tocar las Fases E/F**.

### Backend

1. **Cota de horarios por usuario** — `createSchedule` rechaza con `409` al superar `MAX_SCHEDULES_PER_USER = 100` (`backend/controllers/scheduleController.js`).
2. **`imagen_url` de importaciones exige `https`** — `normalizeAnimeImport` usa `isValidHttpsUrl` (coherente con streaming/perfil); se rechaza `http://` (`backend/utils/animeImport.js`).
3. **Menos PII en `billing_events`** — nuevo `serializeBillingPayload` trunca el cuerpo (>20 KB) y se purgan a diario los eventos >`BILLING_EVENTS_RETENTION_DAYS` (90 por defecto) (`backend/utils/billingPayload.js`, `backend/jobs/notificationScheduler.js`, ambos proveedores).
4. **Firebase con configuración parcial** — si faltan variables, se intenta `firebase-service-account.json` antes de deshabilitar la auth, con aviso explícito (`backend/config/firebase.js`).
5. **Aviso de TLS de DB** — en producción, si `DB_SSL_STRICT !== 'true'` se emite una advertencia al arrancar (`backend/config/database.js`).
6. **Semántica de `isValidRating`** — documentado: `0` = "sin calificar" para la nota general del anime; las calificaciones por episodio/temporada siguen exigiendo 1–5 (`backend/utils/validation.js`).

### Frontend

1. **`SeasonModal`** — cierra con Escape, `role="dialog"`/`aria-modal`/`aria-labelledby`, y `onSelect` ahora devuelve resultado con feedback de error (`SeasonModal.jsx`, `Dashboard.addNewSeason`).
2. **`Filters`** — `htmlFor`/`id` en los selects y `aria-expanded`/`aria-controls` en el toggle.
3. **Menú de `AnimeCard`** — mide la altura real del menú (`useLayoutEffect`) en vez de asumir 200 px.
4. **`ProfileModal`** — el modal Premium ya hace scroll (misma rama que `profile`); `reset()` limpia `profileData`, animes, bio, avatar, color, favorito, privacidad y preferencias.
5. **`PremiumModal`** — el portal exige `checkoutReady` (`billingEnabled && billingConfigured`) y `handleCheckout` recibe el plan explícito en vez de leer un `selectedPlan` obsoleto.
6. **`Dashboard.updateAnime`** — mergea (`{ ...a, ...data }`) la respuesta del servidor en vez de reemplazar el anime.
7. **`MusicPlayer`** — eliminado `playerRef` muerto y corregido el comentario del iframe.
8. **`NotificationButton`** — eliminados los logs de depuración (incluido el troceo de VAPID).
9. **`ImportAnimeModal`** — `catch` sin variable.

**Tests añadidos:** casos de tope/under-tope en `scheduleController.test.js`, rechazo de `http://` en `animeImport.test.js` y `billingPayload.test.js`.

**Verificación:** backend `114/114`, frontend `24/24`, build local OK (`main.ba070fae.js`).

---

## 1.4 Fase F (parcial): avatares, publicidad y tests HTTP de integración

Se adelantaron piezas de la Fase F y se cerró parte de la brecha de tests de §7.

### Arquitectura de testabilidad

- **`backend/app.js`** — la app Express se extrajo de `server.js` y se exporta (`app`, `dbState`, `missingEnv`) sin arrancar el listener ni inicializar la DB. `backend/server.js` queda solo como arranque.

### Tests HTTP de integración (`backend/tests/httpIntegration.test.js`)

Levantan el `app` en un puerto efímero (`tests/httpTestClient.js`) y cubren: forma endurecida de `/health` (sin fugas), CORS (permitido/bloqueado), `404`, JSON inválido (`400`), `authMiddleware` (sin token, formato inválido, token corrupto, JWT expirado con `TOKEN_EXPIRED`, JWT legacy válido) e **IDOR** en animes, ratings y schedules.

### Subida de avatares (almacenamiento + borrado)

- `backend/config/storage.js` + `backend/utils/avatarStorage.js`: valida data URL (PNG/JPEG/WebP por **bytes mágicos**, ≤1 MB), guarda en `UPLOAD_DIR/avatars`, sirve en `/uploads` (`Cross-Origin-Resource-Policy`) y **borra el archivo anterior** al reemplazar el avatar o eliminar la cuenta.
- `POST /api/profile/avatar` (`profileController.uploadAvatar`).
- Frontend: `profileAPI.uploadAvatar` y botón "Subir imagen" en `ProfileModal`.

### Publicidad

- Tablas `ad_campaigns` y `ad_impressions`, columna `user_profiles.ads_consent`, y campaña "de la casa" opcional por env (`ADS_HOUSE_*`).
- `adsService` (consentimiento, tope `ADS_MAX_IMPRESSIONS_PER_DAY` por 24 h, selección ponderada) + `GET /api/ads/:slot`, `GET/PUT /api/ads/consent`.
- Frontend: `adsAPI` y `AdSlot` que pide consentimiento y renderiza creatividades reales (imagen + enlace `nofollow sponsored`). Se apaga para Premium o si `ADS_ENABLED=false`.

**Tests añadidos:** `adsService.test.js`, `avatarStorage.test.js` y `httpIntegration.test.js`.

**Verificación:** backend `134/134`, frontend `24/24`, build local OK (`main.bef52b33.js`).

---

## 1.5 Pagos multi-proveedor (Mercado Pago + Stripe) y páginas legales

Pensado para una app **mundial**: antes el backend elegía un único proveedor global; ahora se pueden habilitar **ambos a la vez** y el usuario elige.

- **`billingProvider`** pasa a resolver por proveedor: `getAvailableProviders()` (los que tienen credenciales + `BILLING_ENABLED=true`) y `resolveProvider(name)` (el pedido explícito o el default `BILLING_PROVIDER`). `mercadopago` y `stripe` quitaron su gate de proveedor y ahora dependen solo de sus credenciales.
- **Checkout/portal** aceptan `provider`; `getPlans` devuelve `billingProviders`; `entitlements.provider` expone el proveedor de la suscripción activa.
- **Webhooks** explícitos: `POST /api/billing/webhook/mercadopago` y `/stripe` (se mantiene `/webhook` para el proveedor por defecto).
- **Mercado Pago** ahora autoregistra `notification_url` en el `preapproval` si `PUBLIC_API_URL` está seteada.
- **Frontend**: `PremiumModal` muestra un selector de método de pago cuando hay más de uno disponible.
- **Legal**: `frontend/public/terms.html` y `privacy.html` (estáticas, públicas) + enlaces desde `PremiumModal` y el login.

**Tests:** `getAvailableProviders`, `resolveProvider` (no configurado/desconocido) en `billingProvider.test.js`.

**Verificación:** backend `137/137`, frontend `24/24`, build local OK (`main.a4fa3648.js`).

**Decisión actual (2026-12):** por ahora se deja **solo Mercado Pago**. El módulo de Stripe queda implementado pero **inactivo** para una cuenta argentina (Stripe no acepta empresas/personas de Argentina). Estado verificado: MP redirige al checkout; probar con cuenta vendedora/compradora de prueba (MP bloquea pagarse a uno mismo y no permite cobros menores a `$15.00 ARS`).

> ⏳ **Falta: método de pago internacional.** Para cobrar fuera de LatAm hay que integrar un **Merchant of Record** (recomendado: **Paddle** o **Lemon Squeezy**) que si acepta fundadores argentinos, cobra en USD a cualquier país y maneja los impuestos/VAT globales. Se implementaría como un proveedor nuevo siguiendo el patrón de `mercadoPagoProvider.js` / `stripeProvider.js` y se engancha solo en el selector de `PremiumModal`. PayPal/Stripe Atlas son alternativas con más fricción.

---

## 2. Resumen ejecutivo por prioridad

| Prioridad | Área | Estado |
| --- | --- | --- |
| **Alta** | Idempotencia de suscripciones (UNIQUE por proveedor + webhooks concurrentes) | ✅ resuelto (Fase C) |
| **Alta** | Idempotencia del scheduler push (solo memoria, multi-instancia) | ✅ resuelto (Fase D, tabla `schedule_notifications`) |
| **Alta** | Deploy de Render atrasado (6 commits) | Pendiente operativo (Fase E) |
| **Alta** | El pago de Mercado Pago no activa Premium (`payment`/`merchant_order` ignorados) | ✅ resuelto (código, §12.6); falta sandbox E2E |
| **Media** | Editar animes en `por_ver` bloqueado | ✅ resuelto (Fase A) |
| **Media** | Componentes anidados en `ScheduleCalendar` (remounts) | ✅ resuelto (Fase A) |
| **Media** | Carrera al cambiar de club + polling del chat | ✅ resuelto (Fase A) |
| **Media** | `GET /api/clubs/:id` no exige membresía | ✅ resuelto (Fase D, miembros solo a integrantes) |
| **Media** | `PUT /api/schedules/:id` solo edita el toggle de notificación | ✅ resuelto (Fase B) |
| **Media** | Columnas legacy de recuperación de contraseña sin usar | ✅ resuelto (Fase B) |
| **Media** | `animes.generos` se muestra pero nunca se guarda | ✅ resuelto (Fase B) |
| **Media** | Cobertura de tests insuficiente en piezas críticas | Mejorada; siguen faltando HTTP de integración y `animeController` |
| **Media** | Pagos/aparte de flags apagados, sin sandbox E2E | Pendiente operativo (Fase E) |
| **Baja** | Timers sin cleanup, labels sin `htmlFor`, logs de depuración, código muerto | ✅ resuelto (§1.3), salvo logs de backend (refactor a logger, §8.3) |
| **Baja** | Endurecer `/health` y rate limits específicos | ✅ resuelto (Fase D); TLS de DB documentado |

No se detectaron caídas deterministas ni endpoints rotos. La mayoría de los hallazgos restantes son operativos (deploy, sandbox de pagos) o deuda menor.

---

## 3. Funcionalidades completas (verificadas en código)

- **Auth Firebase**: registro con username, login email/password, Google, logout, reset por Firebase, verificación de email con pantalla `VerifyEmail`, refresh de token con `onIdTokenChanged`.
- **Auth legacy**: `/auth/register` y `/auth/login` con JWT, deshabilitados con 503 si falta `JWT_SECRET` (ya no se usan desde la UI).
- **CRUD de animes**: crear, listar, editar nombre/tipo/capítulos/estado/calificación, eliminar; portadas automáticas (bundled → AniList → Jikan) con caché de fallos y concurrencia 3; bloqueo de nombres duplicados por usuario con `409` (`LOWER(TRIM(nombre))`).
- **Importación JSON/TSV**: límite 500 animes y cuerpo 2 MB, parser TSV con estrellas/numérico/vacío, modo reemplazo transaccional, errores visibles, actualización de portadas de existentes.
- **Estados**: `viendo`, `por_ver`, `completado`, `abandonado` (unificado con el viejo `pausado`, con migración de datos y de importaciones legacy).
- **Filtros y orden**: tipo, rating exacto, nombre asc/desc, episodios asc/desc, rating desc, recientes.
- **Calificaciones granulares**: temporada y episodio con 1–5 estrellas; `animes.calificacion` se mantiene como nota general; ownership validado.
- **Streaming**: catálogo `streaming_services` seed, una fuente preferida por anime con URL `https`, deep links en push y SW.
- **Perfil/XP/logros**: `user_profiles`, `user_stats`, `xp_events` (idempotente por `user_id/type/ref_id` con topes diarios), 5 logros seed, avatar por URL https, bio, color, favorito, privacidad; borrado en cascada.
- **Amigos**: búsqueda, solicitudes, aceptación (incluida aceptación automática de solicitud inversa), eliminación, notificaciones y campanita con polling.
- **Clubes**: crear/unir/salir/eliminar, publicaciones (1000 chars), chat grupal (500 chars, polling 5 s), miembros, borrado por autor o dueño, deep link `?view=clubs&club=<id>`, UI tipo Twitter/X de 3 columnas en escritorio y lista/detalle en móvil.
- **Notificaciones**: tabla `notifications`, preferencias por categoría (`calendar`, `friend_requests`, `club_posts`, `club_chat`), gating en `notifyUser`, marcar leída/todas.
- **Calendario y push**: CRUD de horarios, toggle por horario, scheduler cada minuto en `SCHEDULER_TIMEZONE`, Web Push con VAPID, desuscripción en logout, SW con `notificationclick` sanitizado.
- **Premium/pagos**: entitlements, `plans` seed, Mercado Pago (preapproval/webhook firmado/cancelación) y Stripe (checkout/portal/webhook) tras un facade `billingProvider`; UI `PremiumModal` y `useEntitlements`. Flags apagados por defecto.
- **Infra**: `/ping` y `/health`, arranque degradado con reintentos, CORS, Helmet, rate limit, manejo 400/413/503, PWA con aviso de actualización, reproductor de música.

---

## 4. Funcionalidades a medio terminar / incompletas

> **Nota:** varios de estos ítems ya se resolvieron: Fase A → editar `por_ver` (11) y finalizar sin calificar (12); Fase B → edición de horarios (3), géneros (1), perfil público (4), búsqueda de clubes (5), stats/logros (6, 7), paginación (13), columnas legacy (2) y validación de `markRead` (15); Fase C/D → suscripciones push reasignables (14).

1. **Géneros de anime sin persistir** — La columna `animes.generos` se crea/migra (`backend/initDatabase.js:118,144-150`) y se muestra en la ficha (`frontend/src/components/AnimeDetailsModal.jsx:274-275`), pero **ningún** controlador la escribe (`createAnime`/`updateAnime`/import no la incluyen) ni se captura desde AniList. Siempre queda vacía.
2. **Recuperación de contraseña legacy sin implementar** — Se crean/migran `recovery_pin`, `reset_token`, `reset_token_expiry` (`backend/initDatabase.js:50-52,69-79`), pero no existe ningún endpoint ni controlador que las use. El reset real va por Firebase.
3. **Edición de horarios incompleta** — `PUT /api/schedules/:id` solo permite `notification_enabled` (`backend/controllers/scheduleController.js:103-141`). No se puede cambiar día, hora o anime sin borrar y recrear (el README lo admite).
4. **Perfil público sin UI** — `GET /api/profile/:username` y `profileAPI.getPublic` (`frontend/src/services/api.js:206`) existen, pero ningún componente los consume.
5. **Búsqueda de clubes server-side sin usar** — El backend implementa `?q=` (`backend/controllers/socialController.js:396-402`) y `clubAPI.getAll(q)` (`frontend/src/services/api.js:279`), pero `ClubsPage` filtra en el cliente (`frontend/src/pages/ClubsPage.jsx:375-380`).
6. **Estadísticas de usuario parciales** — `user_stats` solo guarda `total_xp` (`backend/initDatabase.js:316-328`). El diseño original pedía `episodes_watched`, `animes_completed`, `current_streak`, `longest_streak`.
7. **Logros escasos** — Solo 5 logros seed (`backend/initDatabase.js:365-372`) y el evaluador solo cubre esos (`backend/services/xpService.js:84-113`). Faltan: 100 episodios vistos, 10 completados, 25 calificaciones, perfil completo, racha de 30 días.
8. **Avatares sin subida de archivos** — ✅ (parcial, §1.4) hay subida a disco con borrado; falta apuntar `UPLOAD_DIR` a storage persistente en producción (Render disco).
9. **Anuncios sin implementar** — ✅ (parcial, §1.4) hay campañas, consentimiento y límite de frecuencia; falta red publicitaria real y revisión legal.
10. **Pagos sin validar en sandbox** — MP implementado y en uso; Stripe queda implementado pero **inactivo** (no acepta cuentas argentinas). Falta: prueba E2E en sandbox de MP, precios/trial/reembolsos definidos y **un método de pago internacional (MoR: Paddle/Lemon Squeezy)** para cobrar fuera de LatAm (§1.5).
11. **Editar animes en `por_ver` bloqueado (bug de UX)** — `canEdit` excluye `'por_ver'` (`frontend/src/components/AnimeCard.jsx:168`), así que no se puede cambiar nombre ni tipo de un anime por ver.
12. **No se puede finalizar sin calificar** — El botón "Finalizar" queda deshabilitado con `rating === 0` en móvil y desktop (`frontend/src/components/AnimeCard.jsx:440,640`). Decidir si es intencional o permitir completar sin estrellas.
13. **Notificaciones sin paginación** — `LIMIT 30` fijo en la lista y `LIMIT 100` en clubes; no hay scroll infinito ni paginación.
14. ~~**Suscripciones push reasignables**~~ ✅ **Resuelto (Fase D):** la unicidad pasó a `(user_id, endpoint)` y el upsert no reasigna `user_id`.
15. **`markRead` no valida `affectedRows`** — Devuelve `{ok:true}` aunque la notificación no exista (`backend/controllers/notificationController.js:76-94`).

---

## 5. Bugs y problemas detectados

> **Nota:** los ítems de UX/componentes de la Fase A (editar `por_ver`, finalizar sin calificación, componentes anidados de `ScheduleCalendar`, carrera de clubes/chat, polling de notificaciones, `setTimeout` sin cleanup y colores de hover) ya están corregidos (ver §1.1).

### 5.1 Backend

> ✅ = resuelto (Fases A–D o §1.3). ⏳ = sigue abierto.

| Sev | Hallazgo | Evidencia |
| --- | --- | --- |
| Alta | ✅ `subscriptions` ahora tiene `UNIQUE (provider, provider_subscription_id)` y upsert atómico; webhooks concurrentes no duplican | `backend/initDatabase.js`, `backend/services/mercadoPagoProvider.js`, `backend/services/stripeProvider.js` |
| Alta | ✅ Idempotencia del scheduler en DB (`schedule_notifications` con `UNIQUE (schedule_id, scheduled_for)`), no solo memoria | `backend/jobs/notificationScheduler.js` |
| Alta | ✅ El cron usa guard `isRunning`; no se solapa si una corrida tarda >60 s | `backend/jobs/notificationScheduler.js` |
| Media | ✅ `authMiddleware` legacy completa `email` (desde el token o la DB); el checkout Premium ya no falla para usuarios legacy | `backend/middleware/authMiddleware.js`, `backend/controllers/authController.js` |
| Media | ✅ El webhook resuelve `payment`/`merchant_order` a su suscripción y activa Premium; un pago sin suscripción asociada queda solo en `billing_events` (§12.6) | `backend/services/mercadoPagoProvider.js` |
| Media | ✅ Mercado Pago firma sobre `data.id` (ya no cae en `query.id`) | `backend/services/mercadoPagoProvider.js` |
| Media | ✅ `upsertSubscription` valida que `external_reference` apunte a un usuario existente antes de insertar | `backend/services/mercadoPagoProvider.js` |
| Media | ✅ `/health` ya no expone `missingEnv`, `attempts`, `lastAttemptAt` ni `lastError` (`DB_HOST`) | `backend/server.js` |
| Media | ✅ TLS de DB: se mantiene `rejectUnauthorized: false` por defecto, pero en producción se emite aviso si `DB_SSL_STRICT!=='true'` | `backend/config/database.js`, `backend/.env.example` |
| Media | ✅ Rate limits específicos para `/animes/import`, `/animes/refresh-covers` y `/billing/webhook` | `backend/server.js` |
| Media | ✅ `scheduleController` limita a 100 horarios por usuario (`409` al superar) | `backend/controllers/scheduleController.js` |
| Baja | ✅ `isValidRating` documentado: `0` = sin calificar (general); episodios/temporada exigen 1–5 | `backend/utils/validation.js`, `backend/controllers/ratingController.js` |
| Baja | ✅ `toInteger` rechaza booleanos y cadenas vacías (evita `day: ''` → lunes) | `backend/utils/validation.js` |
| Baja | ✅ Import exige `imagen_url` `https` (coherente con streaming/perfil) | `backend/utils/animeImport.js` |
| Baja | ✅ `billing_events.payload` truncado (>20 KB) y purgado a diario (`BILLING_EVENTS_RETENTION_DAYS`) | `backend/utils/billingPayload.js`, `backend/jobs/notificationScheduler.js` |
| Baja | ✅ Config parcial de Firebase intenta el JSON de servicio antes de caer a JWT legacy (con aviso) | `backend/config/firebase.js` |
| Baja | ✅ `DB_RETRY_MS` ahora está en `.env.example` | `backend/.env.example` |
| Baja | ✅ `stripeProvider.getConfig` ya no asume `stripe` por defecto (consistente con `billingProvider`) | `backend/services/stripeProvider.js` |
| Alta | ✅ **El pago de Mercado Pago no activaba Premium**: el webhook ahora resuelve el `preapproval` desde los eventos `payment`/`merchant_order` (`/v1/payments/{id}`, `/merchant_orders/{id}` y fallback `/preapproval/search?external_reference=`) y llama a `upsertSubscription` (ver §12.6) | `backend/services/mercadoPagoProvider.js:302-372` |

### 5.2 Frontend

> ✅ = resuelto (Fase A o sección §1.3).

| Sev | Hallazgo | Estado / Evidencia |
| --- | --- | --- |
| Media | `ScheduleCalendar` define componentes anidados → remounts | ✅ Fase A |
| Media | `ClubsPage`: `handleViewClub` sin cancelación | ✅ Fase A |
| Media | Polling del chat (5 s) pisaba el envío optimista | ✅ Fase A |
| Media | `NotificationBell`: el polling de 30 s pisaba el estado optimista de "leída" | ✅ Fase A |
| Media | `SeasonModal` sin Escape/`role="dialog"` ni feedback de `onSelect` | ✅ cierra con Escape, `role="dialog"`/`aria-modal`, error visible (`SeasonModal.jsx`, `Dashboard`) |
| Media | Labels de filtros sin `htmlFor`/`id` | ✅ `Filters.jsx` |
| Baja | Menú de `AnimeCard` asumía 200 px | ✅ mide la altura real (`AnimeCard.jsx`) |
| Baja | Varios `setTimeout` sin cleanup | ✅ Fase A |
| Baja | `ProfileModal`: modal Premium sin scroll | ✅ misma rama de scroll que `profile` (`ProfileModal.jsx`) |
| Baja | `reset()` no limpiaba estado del perfil | ✅ limpia perfil, preferencias y campos (`ProfileModal.jsx`) |
| Baja | `PremiumModal`: portal habilitado sin `billingConfigured`; `selectedPlan` obsoleto | ✅ exige `checkoutReady` y pasa el plan explícito (`PremiumModal.jsx`) |
| Baja | `Dashboard.updateAnime` reemplazaba el anime por la respuesta del servidor | ✅ merge `{ ...a, ...data }` (`Dashboard.jsx`) |
| Baja | `MusicPlayer`: `playerRef` muerto y comentario incorrecto | ✅ eliminados (`MusicPlayer.jsx`) |
| Baja | `NotificationButton`: logs de depuración | ✅ eliminados (`NotificationButton.jsx`) |
| Baja | Hover restore con color incorrecto | ✅ Fase A (`AddAnimeModal`, `SeasonModal`) |

### 5.3 Código muerto / no usado

- ✅ `animes.generos` se escribe (Fase B).
- ✅ Columnas legacy de recuperación eliminadas (Fase B).
- ✅ `playerRef` eliminado; `catch (err)` sin uso eliminado (`ImportAnimeModal.jsx`).
- ✅ `onUpdateSchedule` prop eliminado (Fase A); `profileAPI.getPublic` y `clubAPI.getAll(q)` ya tienen consumidores (Fase B).
- ⏳ ~20 `console.log` en backend (`controllers/services/middleware/jobs`) — parte del refactor a logger (§8.3).

---

## 6. Seguridad y datos

- **SQL injection:** no se detectó concatenación de input; todas las queries usan placeholders `?`. La interpolación `${column}` en `notificationService.js:81` viene de un mapa fijo.
- **Ownership/IDOR:** animes, schedules, ratings, streaming, perfil, amistades y contenido de clubes validan pertenencia. `GET /api/clubs/:id` ahora solo expone la lista de miembros a quienes pertenecen al club (el resto recibe `membersRestricted`).
- **Webhooks:** firma HMAC con `timingSafeEqual` y ventana de timestamp en ambos proveedores, dedupe por `billing_events (provider, event_id)` y `UNIQUE (provider, provider_subscription_id)` con upsert atómico.
- **XP:** idempotente con `xp_events UNIQUE (user_id, type, ref_id)` y captura de `ER_DUP_ENTRY`.
- **Push:** idempotencia del scheduler en DB y suscripciones únicas por `(user_id, endpoint)`.
- **Pendiente:** activar TLS de DB estricto en producción (`DB_SSL_STRICT=true`; ya hay aviso al arrancar), Términos/Privacidad/consentimiento antes de habilitar anuncios o cobros.

---

## 7. Cobertura de tests

**Backend (18 archivos):** `animeCovers`, `animeImport`, `auth`, `billingPayload`, `billingProvider`, `billing`, `clubCommunity`, `dbErrors`, `mercadoPagoProvider`, `mercadoPagoWebhook`, `notifications`, `profileXp`, `pushSubscription`, `ratingStreaming`, `scheduleController`, `scheduler`, `social`, `validation`.

**Frontend (9 suites):** `DetailsAndProfile`, `MobileNav`, `NotificationBell`, `SocialModal`, `ClubsPage`, `importParser`, entre otras.

**Falta cubrir (prioridad):**
- Backend: ✅ tests HTTP de integración (auth, IDOR, CORS, `404`, `/health`) y `adsService`/avatar. Falta: `stripeProvider` dedicado y ramas `checkout.session.completed` / `invoice.payment_failed`; `animeController` CRUD/ownership; `notificationController`; rate limit.
- Frontend: `AnimeCard` (contador optimista de capítulos), `ScheduleCalendar` (crear/editar horarios), `Dashboard` (update optimista con rollback), `NotificationButton` (suscripción push), `Filters`, `Statistics`, `AddAnimeModal`, `ImportAnimeModal`, `SeasonModal`, `PremiumModal`, `MusicPlayer`, `Navbar`, `AdSlot`.

---

## 8. Deuda técnica y refactors recomendados

1. **Migraciones gestionadas:** hoy `initDatabase.js` corre `ALTER TABLE` en cada arranque; conviene un runner de migraciones versionadas para evitar locks y facilitar rollback.
2. ~~**Componentes anidados** en `ScheduleCalendar`~~ ✅ resuelto (Fase A).
3. **Logs:** reemplazar `console.log` por un logger con nivel y sin datos sensibles (usernames, VAPID).
4. **Paginación/cursor** en notificaciones y clubes ✅ (Fase B); falta en posts/mensajes de club.
5. ~~**Idempotencia de scheduler** a nivel DB~~ ✅ resuelto (tabla `schedule_notifications`, Fase D).
6. **Constantes/contratos compartidos** entre frontend y backend para no repetir validaciones (p. ej. límites de longitud).
7. **Accesibilidad:** `htmlFor`/`id`, `role="dialog"`/`aria-modal`, focus trap y `aria-expanded` en modales/filtros.

---

## 9. Roadmap propuesto

### Fase A — Correctitud y bugs (corta) ✅ completada
1. Editar animes en `por_ver` (`AnimeCard.canEdit`).
2. Decidir y, si aplica, permitir **finalizar sin calificación**.
3. Extraer componentes anidados de `ScheduleCalendar`.
4. Resolver carrera al cambiar de club y el doble manejo optimista/polling del chat.
5. Evitar que el polling de `NotificationBell` pise el estado optimista.
6. Limpiar `setTimeout` sin cleanup y corregir colores de hover.
7. Tests de regresión de los puntos anteriores.

### Fase B — Completar features a medias (media) ✅ completada
1. Edición completa de horarios (día/hora/anime) o documentarlo definitivamente.
2. Persistir y mostrar `generos` (capturarlos en creación/edición/import o quitarlos de la UI).
3. UI de perfil público + enlace desde la lista de amigos.
4. Búsqueda server-side de clubes en `ClubsPage` o eliminar el parámetro muerto.
5. Ampliar `user_stats` (episodios, completados, rachas) y logros planeados.
6. Paginación de notificaciones y clubes.
7. Quitar o implementar las columnas legacy de recuperación de contraseña.

### Fase C — Pagos e idempotencia (media) ✅ código completo; sandbox pendiente
1. ✅ `UNIQUE (provider, provider_subscription_id)` + upsert atómico en ambos proveedores.
2. ✅ Validar `external_reference` y manejar `payment`/`merchant_order`.
3. ⏳ Probar Mercado Pago en sandbox: alta, autorización, renovación, pago rechazado, cancelación desde la app y desde MP, webhook duplicado.
4. ⏳ Definir precios, moneda, trial y política de reembolsos; términos y privacidad.

### Fase D — Seguridad e infraestructura (media) ✅ código completo
1. ✅ Endurecer `/health` (no exponer `missingEnv`/`lastError`/`DB_HOST`).
2. ✅ Documentar `DB_SSL_STRICT` (activar en producción).
3. ✅ Rate limits específicos para import, refresh-covers y webhook.
4. ✅ Unicidad de endpoint push por usuario y upsert sin reasignar dueño.
5. ✅ Exigir membresía para ver los miembros de `GET /api/clubs/:id`.

### Fase E — Deploy y E2E (operativo)
1. Redeploy de Render con los commits pendientes (`1734356f` … `3885a9f5`).
2. Verificar `/health` con el commit nuevo y que las tablas nuevas existan.
3. E2E manual en producción: auth, animes, import, estados, ratings/streaming, perfil/XP, amigos/clubes, notificaciones/calendario, PWA/offline, música.
4. Revisar logs de Render durante las pruebas.

### Fase F — Backlog de producto (larga)
- ⏳ **Chat privado entre amigos** (§12.1).
- ⏳ **Ver anime en conjunto con un amigo** (watch party, §12.2).
- ✅ **Sección de búsqueda de animes** con puntuaciones (§12.3).
- ✅ **Reorganización del menú móvil** y **Configuración como página completa** (§12.4, §12.5).
- ✅ Subida de avatares con borrado de archivos (§1.4); falta storage **persistente** en producción (`UPLOAD_DIR` en disco de Render).
- ✅ (parcial) Publicidad con consentimiento y límites (§1.4); falta red publicitaria real y revisión legal.
- ⏳ **Método de pago internacional** para cobrar fuera de LatAm (MoR: Paddle/Lemon Squeezy) — Stripe no sirve para cuentas argentinas (§1.5).
- Offline real de datos (no solo shell).
- Deep links nativos (app links), reseñas/notas, listas personalizadas, recomendaciones.

---

## 10. Comandos de verificación

```bash
# Backend
npm --prefix backend test

# Frontend (tests)
cd frontend && CI=true node node_modules/react-scripts/bin/react-scripts.js test --watchAll=false

# Frontend (build)
cd frontend && CI=false node node_modules/react-scripts/bin/react-scripts.js build

# Health de producción
curl -s https://anime-tracker-yape.onrender.com/health
```

---

## 11. Riesgos y notas operativas

- **No** probar auth/borrado de cuenta ni pagos contra datos de producción sin una cuenta de prueba y backup previo.
- Antes de aplicar migraciones aditivas, hacer backup de la DB y confirmar que la versión de MySQL/TiDB soporta las FK usadas.
- La integración de pagos ya está desplegada pero **apagada**: no habilitar cobros ni anuncios sin credenciales, términos, privacidad/consentimiento y validación sandbox.
- El build local falla con `npm run build` por permisos de `node_modules/.bin/react-scripts`; usar el comando con `node` directo (documentado arriba). En CI funciona porque reinstala dependencias.
- `imports/animes.csv` e `imports/animes-import.json` están versionados (ver §1).
- Las migraciones nuevas (`UNIQUE` de `subscriptions`, `UNIQUE (user_id, endpoint)` de push y tabla `schedule_notifications`) se aplican en el arranque; si hubiera duplicados históricos, el `ALTER` se registra como advertencia y continúa.
- El frontend elige portadas en runtime (AniList/Jikan); si la API externa falla, se conserva el placeholder.

---

## 12. Nuevas funcionalidades solicitadas (backlog de producto)

Solicitadas el 2026-12-25. Son requerimientos de producto nuevos, además del roadmap de §9.

### 12.1 Chat privado entre amigos

- Hoy el chat solo existe **grupal dentro de un club** (`club_messages`, polling 5 s, `frontend/src/pages/ClubsPage.jsx`). No hay conversación directa amigo-a-amigo.
- Se debe agregar **chat privado 1-a-1** entre usuarios que **sean amigos**.
- Backend previsto: tabla `direct_messages` (`sender_id`, `recipient_id`, `body`, `created_at`, `read_at`) con `UNIQUE`/índices por par ordenado; endpoints `GET /api/social/messages/:friendId` (paginado por cursor) y `POST /api/social/messages/:friendId`; validar que exista una amistad aceptada entre ambos (reusar la verificación de `socialController`).
- Frontend previsto: hilo de conversación accesible desde la lista de amigos y/o el perfil público; reutilizar el patrón de polling + merge optimista ya usado en el chat de clubes (`pendingMessagesRef`/`applyMessages`), sin repetir la carrera ya corregida en la Fase A.

### 12.2 Ver anime en conjunto con un amigo (watch party)

- Poder **ver un anime en simultáneo con un amigo** dentro de la app.
- Alcance mínimo a definir: sala/sesión compartida con el anime y el episodio actual, progreso sincronizado y chat durante la reproducción (reutilizando 12.1 o el chat del club).
- Backend previsto: tabla de sesiones (`watch_parties` / `watch_party_members` con el `user_id` del anfitrión, anime/episodio y estado), endpoints para crear/unirse/actualizar posición y consultar el estado; push/notificación al invitado.
- Decisión de producto pendiente: **qué se reproduce** (solo sincronizar el contador de episodios/progreso, o incrustar el reproductor). El streaming actual solo guarda una **fuente preferida** por anime, sin reproductor embebido, así que la v1 realista es sincronizar progreso + chat, no video compartido.

### 12.3 Sección de búsqueda

**Estado:** ✅ **Hecho** el 2026-12-25.

- Nueva pestaña **Buscar** en la barra de categorías del dashboard (visible en escritorio y móvil).
- Backend: `GET /api/animes/search?q=` (`animeController.searchAnimes`) con validación (término no vacío, ≤100 chars), rate limit propio (`60/15 min`) y caché de 5 min por término (`imageService.buscarAnimes`). Consulta **AniList** (`Page.media(search, sort: SEARCH_MATCH)`) con **fallback a Jikan**, y devuelve portada, **puntuación** (escala 0–10), géneros, episodios, formato, año y sinopsis. Marca `en_lista` comparando con los animes del usuario.
- Frontend: `frontend/src/components/SearchAnime.jsx` (input, resultados en grilla con puntuación y botón **Agregar** / **En tu lista**) y `addFromSearch` en `Dashboard` (crea el anime en estado `viendo`).
- Tests: `backend/tests/animeSearch.test.js` (3) y `frontend/src/components/SearchAnime.test.js` (2). **Backend 142/142, frontend 27/27.**


### 12.4 Reorganización del menú móvil

**Estado:** ✅ **Hecho** el 2026-12-25.

- En **móvil**, se quitaron del menú (hoja "Menú" de `frontend/src/components/MobileNav.jsx`): **Amigos**, **Clubes**, el **tema claro/oscuro** y **Notificaciones** (push).
  - Amigos y Clubes siguen en la **barra inferior** (botón **Social**, hoja "Amigos y clubes").
  - Tema y notificaciones se movieron a **Configuración** (§12.5).
- La hoja "Menú" quedó con: tarjeta de perfil, **Configuración** y **Cerrar sesión**.
- Test nuevo en `frontend/src/components/MobileNav.test.js` que fija el nuevo contenido del menú.


### 12.5 Configuración como página completa (no un desplegable)

**Estado:** ✅ **Hecho** el 2026-12-25.

- **Configuración** dejó de ser un "cuadrito" de modal para renderizarse como **página completa**: `frontend/src/components/ProfileModal.jsx` ahora ocupa toda la pantalla (`position: fixed; inset: 0`, fondo `var(--bg)`, `min-height: calc(100vh - 2rem)`, ancho máx. 42rem centrado y scroll propio).
- Dentro de Configuración se agregaron: el **selector de tema claro/oscuro** (reusa `useTheme`) y el **toggle de notificaciones push** (`NotificationButton`, en la vista *Notificaciones*).
- Aplica tanto desde móvil como desde el dropdown del `Navbar` (ambos abren el mismo componente).


### 12.6 Bug: pagar Premium no actualiza a Premium

**Síntoma reportado:** alguien pagó el plan Premium, el pago **llega y se registra** (aparece en `billing_events`), pero la cuenta **no pasa a Premium**.

**Estado:** ✅ **Resuelto (código)** el 2026-12-25.

**Causa raíz (verificada en código):** el webhook de Mercado Pago **ignoraba** los eventos `payment` y `merchant_order` —los que MP envía por defecto al cobrar una suscripción— y solo activaba Premium con `subscription_preapproval` / `subscription_authorized_payment` (`backend/services/mercadoPagoProvider.js`). El evento se guardaba en `billing_events` y se respondía `200`, pero **nunca** se creaba/actualizaba la fila de `subscriptions`. Como `getEntitlements` exige una suscripción con `status IN ('active','trialing')` (`backend/services/entitlements.js:19-34`), `premium` quedaba en `false`.

**Fix aplicado:**
1. La rama `payment`/`merchant_order` ahora consulta el recurso notificado (`/v1/payments/{id}` o `/merchant_orders/{id}`), resuelve su `preapproval_id` (`preapproval_id`, `metadata.preapproval_id`, …) y llama a `upsertSubscription`; si el pago no trae el id, cae a `/preapproval/search?external_reference=<userId>` y toma la suscripción `authorized` (`backend/services/mercadoPagoProvider.js`). Un pago realmente sin suscripción asociada se sigue registrando solo en `billing_events`.
2. Tests actualizados/agregados en `backend/tests/mercadoPagoWebhook.test.js`: activación por `payment` con `preapproval_id`, por `external_reference` y pago único sin suscripción. **Backend 139/139.**

**Pendiente operativo:** setear `PUBLIC_API_URL` en producción (y/o configurar el tópico de suscripciones en el panel de MP) y probar el flujo completo en sandbox.


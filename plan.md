# Plan de auditoría y correcciones — Anime Tracker

Fecha: 2026-12-25.
Alcance: revisión completa de `backend/` y `frontend/src/`, esquema de base de datos, tests unitarios y de componentes, build de producción y estado de deploy. No se ejecutaron pruebas E2E contra la base de datos de producción ni pagos reales.

Este documento reemplaza la versión anterior. Es un inventario vivo de: funcionalidades **completas**, funcionalidades **a medio terminar**, **bugs encontrados**, deuda técnica, cobertura de tests y roadmap.

---

## 1. Estado actual verificado

| Ítem | Estado |
| --- | --- |
| Tests backend | **96/96 pasan** (`npm --prefix backend test`) |
| Tests frontend | **24/24 pasan**, 10 suites (`CI=true node node_modules/react-scripts/bin/react-scripts.js test --watchAll=false`) |
| Build local | OK — `main.122691c7.js` + `main.46c47b98.css` |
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

## 2. Resumen ejecutivo por prioridad

| Prioridad | Área | Estado |
| --- | --- | --- |
| **Alta** | Idempotencia de suscripciones (UNIQUE por proveedor + webhooks concurrentes) | Bug real, sin tests |
| **Alta** | Deploy de Render atrasado (6 commits) | Pendiente operativo |
| **Alta** | Idempotencia del scheduler push (solo memoria, multi-instancia) | Bug real |
| **Media** | Editar animes en `por_ver` bloqueado | Bug de UX |
| **Media** | Componentes anidados en `ScheduleCalendar` (remounts) | Bug de rendimiento/estado |
| **Media** | Carrera al cambiar de club + polling del chat | Bug de UX |
| **Media** | `GET /api/clubs/:id` no exige membresía | Decisión de privacidad |
| **Media** | `PUT /api/schedules/:id` solo edita el toggle de notificación | Feature incompleta |
| **Media** | Columnas legacy de recuperación de contraseña sin usar | Código muerto / feature a medias |
| **Media** | `animes.generos` se muestra pero nunca se guarda | Feature incompleta |
| **Media** | Cobertura de tests insuficiente en piezas críticas | Deuda |
| **Media** | Pagos/aparte de flags apagados, sin sandbox E2E | Pendiente |
| **Baja** | Timers sin cleanup, labels sin `htmlFor`, logs de depuración, código muerto | Deuda menor |
| **Baja** | Endurecer `/health`, TLS de DB, rate limits específicos | Seguridad |

No se detectaron caídas deterministas ni endpoints rotos. La mayoría de los hallazgos son de correctitud, robustez y features a medias.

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

> **Nota:** varios de estos ítems ya se resolvieron en la Fase B (ver §1.1): edición de horarios (3), géneros (1), perfil público (4), búsqueda de clubes (5), stats/logros (6, 7), paginación (13), columnas legacy (2) y validación de `markRead` (15).

1. **Géneros de anime sin persistir** — La columna `animes.generos` se crea/migra (`backend/initDatabase.js:118,144-150`) y se muestra en la ficha (`frontend/src/components/AnimeDetailsModal.jsx:274-275`), pero **ningún** controlador la escribe (`createAnime`/`updateAnime`/import no la incluyen) ni se captura desde AniList. Siempre queda vacía.
2. **Recuperación de contraseña legacy sin implementar** — Se crean/migran `recovery_pin`, `reset_token`, `reset_token_expiry` (`backend/initDatabase.js:50-52,69-79`), pero no existe ningún endpoint ni controlador que las use. El reset real va por Firebase.
3. **Edición de horarios incompleta** — `PUT /api/schedules/:id` solo permite `notification_enabled` (`backend/controllers/scheduleController.js:103-141`). No se puede cambiar día, hora o anime sin borrar y recrear (el README lo admite).
4. **Perfil público sin UI** — `GET /api/profile/:username` y `profileAPI.getPublic` (`frontend/src/services/api.js:206`) existen, pero ningún componente los consume.
5. **Búsqueda de clubes server-side sin usar** — El backend implementa `?q=` (`backend/controllers/socialController.js:396-402`) y `clubAPI.getAll(q)` (`frontend/src/services/api.js:279`), pero `ClubsPage` filtra en el cliente (`frontend/src/pages/ClubsPage.jsx:375-380`).
6. **Estadísticas de usuario parciales** — `user_stats` solo guarda `total_xp` (`backend/initDatabase.js:316-328`). El diseño original pedía `episodes_watched`, `animes_completed`, `current_streak`, `longest_streak`.
7. **Logros escasos** — Solo 5 logros seed (`backend/initDatabase.js:365-372`) y el evaluador solo cubre esos (`backend/services/xpService.js:84-113`). Faltan: 100 episodios vistos, 10 completados, 25 calificaciones, perfil completo, racha de 30 días.
8. **Avatares sin subida de archivos** — Solo URL `https` validada; no hay Firebase Storage ni storage de objetos ni borrado de archivos.
9. **Anuncios sin implementar** — `AdSlot` solo renderiza el texto "Espacio publicitario" (`frontend/src/components/AdSlot.jsx:6-11`); no hay campañas, consentimiento, límites de frecuencia ni red publicitaria.
10. **Pagos sin validar en sandbox** — MP y Stripe implementados, pero `BILLING_ENABLED=false`, `PREMIUM_PRICE_CENTAVOS=0` por defecto (`backend/.env.example:47`), sin prueba E2E, sin precios/trial/reembolsos definidos ni términos legales.
11. **Editar animes en `por_ver` bloqueado (bug de UX)** — `canEdit` excluye `'por_ver'` (`frontend/src/components/AnimeCard.jsx:168`), así que no se puede cambiar nombre ni tipo de un anime por ver.
12. **No se puede finalizar sin calificar** — El botón "Finalizar" queda deshabilitado con `rating === 0` en móvil y desktop (`frontend/src/components/AnimeCard.jsx:440,640`). Decidir si es intencional o permitir completar sin estrellas.
13. **Notificaciones sin paginación** — `LIMIT 30` fijo en la lista y `LIMIT 100` en clubes; no hay scroll infinito ni paginación.
14. **Suscripciones push reasignables** — `saveSubscription` hace `ON DUPLICATE KEY UPDATE user_id` (`backend/services/pushNotificationService.js:41-56`); el endpoint es único global, por lo que otro usuario podría "robar" una suscripción existente.
15. **`markRead` no valida `affectedRows`** — Devuelve `{ok:true}` aunque la notificación no exista (`backend/controllers/notificationController.js:76-94`).

---

## 5. Bugs y problemas detectados

> **Nota:** los ítems de UX/componentes de la Fase A (editar `por_ver`, finalizar sin calificación, componentes anidados de `ScheduleCalendar`, carrera de clubes/chat, polling de notificaciones, `setTimeout` sin cleanup y colores de hover) ya están corregidos (ver §1.1).

### 5.1 Backend

| Sev | Hallazgo | Evidencia |
| --- | --- | --- |
| Alta | `subscriptions` no tiene `UNIQUE (provider, provider_subscription_id)` y el upsert es SELECT→INSERT: webhooks concurrentes pueden duplicar suscripciones | `backend/initDatabase.js:430-460`, `backend/services/mercadoPagoProvider.js:228-270`, `backend/services/stripeProvider.js:167-209` |
| Alta | Idempotencia del scheduler solo en memoria (`Set`): multi-instancia o reinicio puede reenviar notificaciones | `backend/jobs/notificationScheduler.js:10,53-84` |
| Alta | El cron no evita solapamiento si una corrida tarda >60 s | `backend/jobs/notificationScheduler.js:18` |
| Media | `authMiddleware` legacy no setea `email` en `req.user`; el checkout Premium usa `req.user.email` → falla para usuarios legacy | `backend/middleware/authMiddleware.js:219-229`, `backend/controllers/billingController.js:45-48` |
| Media | Mercado Pago: `processWebhookEvent` ignora `payment`/`merchant_order` (pago único no soportado); se registra pero no se procesa | `backend/services/mercadoPagoProvider.js:272-289` |
| Media | Mercado Pago: `dataId` con fallback a `query.id` pero la firma se calcula sobre ese valor; notificaciones "topic" pueden fallar verificación | `backend/services/mercadoPagoProvider.js:295-306` |
| Media | `upsertSubscription` no valida que `external_reference` apunte a un usuario existente → `ER_NO_REFERENCED_ROW` propaga 503 y MP reintenta | `backend/services/mercadoPagoProvider.js:239-246` |
| Media | `/health` expone `missingEnv`, `attempts`, `lastAttemptAt` y `lastError` (que puede incluir `DB_HOST`) sin auth | `backend/server.js:123-137,219-225` |
| Media | TLS de DB con `rejectUnauthorized: false` por defecto (MITM hacia MySQL) | `backend/config/database.js:15-20` |
| Media | Rate limiting no específico para `/animes/import`, `/animes/refresh-covers` (llamadas externas) ni webhook | `backend/server.js:78-95` |
| Media | `scheduleController` sin paginación/tope: horarios ilimitados por usuario | `backend/controllers/scheduleController.js:8-98` |
| Baja | `isValidRating` acepta 0 pero `ratingController` exige 1–5 (semántica inconsistente) | `backend/utils/validation.js:19-24`, `backend/controllers/ratingController.js:19-23` |
| Baja | `toInteger` acepta booleanos y `''` (`toInteger(true)===1`, `toInteger('')===0`); permite valores raros en `day`/`hour` | `backend/utils/validation.js:12-15` |
| Baja | Import permite `imagen_url` `http://` pero streaming/perfil exigen `https` | `backend/utils/animeImport.js:58-68` |
| Baja | `billing_events.payload` guarda el body completo del webhook (posible PII) sin política de retención | `backend/initDatabase.js:462-473` |
| Baja | Config parcial de Firebase deshabilita toda la auth Firebase (queda solo JWT legacy) | `backend/config/firebase.js:27-33,44-58` |
| Baja | `DB_RETRY_MS` se usa pero no está en `.env.example` | `backend/server.js:112`, `backend/.env.example` |
| Baja | `stripeProvider.getConfig` asume `stripe` pero `billingProvider` asume `mercadopago` | `backend/services/stripeProvider.js:23`, `backend/services/billingProvider.js:5` |

### 5.2 Frontend

| Sev | Hallazgo | Evidencia |
| --- | --- | --- |
| Media | `ScheduleCalendar` define componentes anidados (`ScheduleItemComponent`, `MobileCalendar`, `DesktopCalendar`, `CellContent`, `Modal`): nueva identidad por render → remounts, se pierde `isHovered`/`isFocus` y el `autoFocus` | `frontend/src/components/ScheduleCalendar.jsx:495-698` |
| Media | `ClubsPage`: `handleViewClub` dispara `get` + `loadClubFeed` sin cancelación; clicks rápidos pueden mezclar club seleccionado y feed | `frontend/src/pages/ClubsPage.jsx:177-198` |
| Media | Polling del chat (5 s) reemplaza mensajes mientras el envío es optimista → duplicados o mensajes perdidos | `frontend/src/pages/ClubsPage.jsx:124-140,341` |
| Media | `NotificationBell`: el polling de 30 s puede pisar el estado optimista de "leída" | `frontend/src/components/NotificationBell.jsx:45,80-87` |
| Media | `SeasonModal` no maneja Escape ni `role="dialog"` y `onSelect` no devuelve resultado → sin feedback si falla el update | `frontend/src/components/SeasonModal.jsx:31-33`, `frontend/src/pages/Dashboard.jsx:186-198` |
| Media | Labels de filtros sin `htmlFor`/`id` (accesibilidad) | `frontend/src/components/Filters.jsx:100,114,130` |
| Baja | Menú de `AnimeCard` asume altura fija 200 px y puede desbordar | `frontend/src/components/AnimeCard.jsx:153` |
| Baja | Varios `setTimeout` sin cleanup (ProfileModal 1500 ms, AnimeDetailsModal 2500 ms, SocialModal, AnimeCard 50 ms) | `ProfileModal.jsx:144`, `AnimeDetailsModal.jsx:89-92`, `SocialModal.jsx:35`, `AnimeCard.jsx:146` |
| Baja | `ProfileModal`: modal Premium sin scroll (solo `view === 'profile'` tiene `overflowY`) | `frontend/src/components/ProfileModal.jsx:288,615` |
| Baja | Estado obsoleto al reabrir perfil: `reset()` no limpia `profileData`/`notificationSettings` | `frontend/src/components/ProfileModal.jsx:120-127` |
| Baja | `PremiumModal`: botón de portal se habilita solo con `billingEnabled`, no con `billingConfigured`; `selectedPlan` leído antes de actualizarse | `frontend/src/components/PremiumModal.jsx:76-84,214` |
| Baja | `Dashboard.updateAnime` reemplaza el anime por la respuesta del servidor (si faltara un campo, se pierde en local) | `frontend/src/pages/Dashboard.jsx:200-216` |
| Baja | `MusicPlayer`: `playerRef` muerto; comentario dice "siempre montado" pero el iframe se desmonta al cerrar | `frontend/src/components/MusicPlayer.jsx:21,138,192` |
| Baja | `NotificationButton`: 11 `console.log` de depuración (incluye troceo de VAPID) | `frontend/src/components/NotificationButton.jsx:35-124` |
| Baja | Hover restore con color incorrecto (`var(--text)` en vez de `--surface-2`) | `frontend/src/components/AddAnimeModal.jsx:186`, `frontend/src/components/SeasonModal.jsx:112` |

### 5.3 Código muerto / no usado

- `animes.generos` (no se escribe nunca).
- `recovery_pin` / `reset_token` / `reset_token_expiry`.
- `playerRef` (`MusicPlayer.jsx:21,138`).
- `onUpdateSchedule` prop (`ScheduleCalendar.jsx:5`).
- `catch (err)` sin uso (`ImportAnimeModal.jsx:38`).
- `profileAPI.getPublic` (`api.js:206`) y parámetro `q` de `clubAPI.getAll` (`api.js:279`) sin consumidores.
- ~20 `console.log` en backend (`controllers/services/middleware/jobs`) y 11 en `NotificationButton`.

---

## 6. Seguridad y datos

- **SQL injection:** no se detectó concatenación de input; todas las queries usan placeholders `?`. La interpolación `${column}` en `notificationService.js:81` viene de un mapa fijo.
- **Ownership/IDOR:** animes, schedules, ratings, streaming, perfil, amistades y contenido de clubes validan pertenencia. **Excepción a decidir:** `GET /api/clubs/:id` (`routes/clubRoutes.js:14`, `socialController.js:468-483`) no exige membresía y expone la lista de miembros a cualquier autenticado.
- **Webhooks:** firma HMAC con `timingSafeEqual` y ventana de timestamp en ambos proveedores, dedupe por `billing_events (provider, event_id)`. Falta UNIQUE por recurso de suscripción (ver 5.1).
- **XP:** idempotente con `xp_events UNIQUE (user_id, type, ref_id)` y captura de `ER_DUP_ENTRY`.
- **Pendiente:** `/health` verboso, TLS de DB estricto opcional, rate limits por endpoint, retención de `billing_events.payload`, Términos/Privacidad/consentimiento antes de habilitar anuncios o cobros.

---

## 7. Cobertura de tests

**Backend (14 archivos):** `animeCovers`, `animeImport`, `auth`, `billingProvider`, `billing`, `clubCommunity`, `dbErrors`, `mercadoPagoProvider`, `mercadoPagoWebhook`, `notifications`, `profileXp`, `ratingStreaming`, `social`, `validation`.

**Frontend (6 archivos):** `DetailsAndProfile`, `MobileNav`, `NotificationBell`, `SocialModal`, `ClubsPage`, `importParser`.

**Falta cubrir (prioridad):**
- Backend: `scheduleController` y scheduler/timezone; `pushRoutes`/`pushNotificationService`; tests HTTP de integración (que ejerzan `authMiddleware`, ownership/IDOR, CORS, rate limit, `/health`); `stripeProvider` dedicado y ramas `checkout.session.completed` / `invoice.payment_failed`; `animeController` CRUD/ownership; `notificationController`.
- Frontend: `AnimeCard` (contador optimista de capítulos), `ScheduleCalendar` (crear/editar horarios), `Dashboard` (update optimista con rollback), `NotificationButton` (suscripción push), `Filters`, `Statistics`, `AddAnimeModal`, `ImportAnimeModal`, `SeasonModal`, `PremiumModal`, `MusicPlayer`, `Navbar`.

---

## 8. Deuda técnica y refactors recomendados

1. **Migraciones gestionadas:** hoy `initDatabase.js` corre `ALTER TABLE` en cada arranque; conviene un runner de migraciones versionadas para evitar locks y facilitar rollback.
2. **Componentes anidados** en `ScheduleCalendar`: extraer a nivel de módulo y memoizar.
3. **Logs:** reemplazar `console.log` por un logger con nivel y sin datos sensibles (usernames, VAPID).
4. **Paginación/cursor** en notificaciones, clubes y posts/mensajes.
5. **Idempotencia de scheduler** a nivel DB (tabla `sent_notifications` o `last_sent_at` en `schedules`).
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

### Fase C — Pagos e idempotencia (media)
1. `UNIQUE (provider, provider_subscription_id)` + upsert atómico en ambos proveedores.
2. Validar `external_reference` y manejar `payment`/`merchant_order`.
3. Probar Mercado Pago en sandbox: alta, autorización, renovación, pago rechazado, cancelación desde la app y desde MP, webhook duplicado.
4. Definir precios, moneda, trial y política de reembolsos; términos y privacidad.

### Fase D — Seguridad e infraestructura (media)
1. Endurecer `/health` (no exponer `missingEnv`/`lastError`/`DB_HOST`).
2. `DB_SSL_STRICT` por defecto en producción; documentar.
3. Rate limits específicos para import, refresh-covers y webhook.
4. Unicidad de endpoint push por usuario y validación de propiedad.
5. Decidir privacidad de `GET /api/clubs/:id` (exigir membresía o limitar campos).

### Fase E — Deploy y E2E (operativo)
1. Redeploy de Render con los commits pendientes (`1734356f` … `3885a9f5`).
2. Verificar `/health` con el commit nuevo y que las tablas nuevas existan.
3. E2E manual en producción: auth, animes, import, estados, ratings/streaming, perfil/XP, amigos/clubes, notificaciones/calendario, PWA/offline, música.
4. Revisar logs de Render durante las pruebas.

### Fase F — Backlog de producto (larga)
- Subida de avatares con storage persistente y borrado de archivos.
- Anuncios con consentimiento, límites y revisión legal.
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
- Pendiente decidir el destino de `imports/animes.csv` y `imports/animes-import.json` (untracked).
- El frontend elige portadas en runtime (AniList/Jikan); si la API externa falla, se conserva el placeholder.

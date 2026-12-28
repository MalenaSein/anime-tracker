# Plan de auditoría y correcciones — Anime Tracker

Fecha: 2026-12-27.
Alcance: revisión completa de `backend/` y `frontend/src/`, esquema de base de datos, tests y build de producción. No se ejecutaron pruebas E2E contra la base de producción ni pagos reales.

Este documento reemplaza la versión anterior. Es un inventario vivo de: funcionalidades **completas**, funcionalidades **a medio terminar**, **bugs**, **código muerto**, accesibilidad pendiente, cobertura de tests y roadmap **end to end**.

> **Nota de mantenimiento:** la versión anterior de este documento quedó desfasada (contaba `164` tests backend y `33` frontend, y referenciaba componentes que ya no existen como `ProfileModal.jsx`). Esta versión refleja el estado real del código en el commit `HEAD`.

---

## 1. Estado actual verificado

| Ítem | Estado |
| --- | --- |
| Commit | `540ceb64` + **lote 3** (sync de Stripe, ESLint) + **lote 4** (limpieza de código muerto, accesibilidad y tests) |
| Tests backend | **210/210 pasan** (`npm --prefix backend test`) |
| Tests frontend | **82/82 pasan**, 22 suites (`CI=true node node_modules/react-scripts/bin/react-scripts.js test --watchAll=false`) |
| ESLint frontend | **0 errores** (`npx eslint src`) |
| Build local | OK — `build/static/js/main.9c570cfe.js` + `main.e83ddb0a.css` |
| Rama | `main` |
| Deploy Render / Pages | **Por verificar** (no comprobado en esta auditoría) |

> **Actualización (lote 4):** se ejecutaron §5 (código muerto), §6 (accesibilidad) y §7 (tests) del plan. Se borraron los 4 archivos muertos y se quitaron los símbolos/estados no usados; se creó el hook `useModal` (Escape + focus trap + restauración de foco) y se adoptó en todos los modales, con labels/`aria-label`/`role="dialog"`/`role="alert"`; se agregaron tests (`useModal`, `adsController`, a11y de `AddAnimeModal`). El lote 3 cerró §4 (ESLint) y H1 (sync de Stripe). Queda §8 (deuda técnica) y lo operativo.

**Stack:** React 18 (CRA 5) + Firebase Auth + PWA (SW solo shell) en el frontend; Node 20 + Express 4 + MySQL/TiDB + Firebase Admin + Web Push en el backend. Deploy: Pages (frontend) y Render (backend).

**Persistencia de imágenes:** las imágenes subidas (avatar, banner, imágenes de club) se guardan en la tabla `media` (columnas `path`/`mime`/`bytes`) y se sirven en `GET /uploads/:folder/:file`; sobreviven a reinicios con filesystem efímero. Fallback a `express.static` para archivos viejos en disco.

---

## 2. Funcionalidades completas (verificadas en código)

- **Auth Firebase**: registro con username, login email/password, Google, logout, reset por Firebase, verificación de email (`VerifyEmail`), refresh de token con `onIdTokenChanged`.
- **Auth legacy**: `/auth/register` y `/auth/login` con JWT, deshabilitados con 503 si falta `JWT_SECRET` (ya no se usan desde la UI).
- **CRUD de animes**: crear, listar, editar nombre/tipo/capítulos/estado/calificación/nota, eliminar; portadas automáticas (bundled → AniList → Jikan) con caché de fallos y concurrencia 3; bloqueo de nombres duplicados por usuario con `409`.
- **Importación JSON/TSV**: límite 500 animes, parser TSV con estrellas/numérico/vacío, modo reemplazo transaccional, errores visibles, actualización de portadas de existentes.
- **Estados**: `viendo`, `por_ver`, `completado`, `abandonado` (unificado con el viejo `pausado`).
- **Filtros y orden**: tipo, rating exacto, nombre asc/desc, episodios asc/desc, rating desc, recientes.
- **Calificaciones granulares**: temporada y episodio con 1–5 estrellas; ownership validado.
- **Streaming**: catálogo `streaming_services` seed, fuente preferida por anime con URL `https`, deep links en push y SW.
- **Búsqueda de animes** (§12.3): `GET /api/animes/search?q=` con AniList + fallback Jikan, caché 5 min, rate limit propio; pestaña **Buscar**.
- **Perfil/XP/logros**: `user_profiles`, `user_stats`, `xp_events`, 14 logros seed (incl. temporada actual), avatar/banner por URL o subida, bio, color, favorito, privacidad; borrado en cascada.
- **Subida de imágenes**: avatar y banner propios (`POST/DELETE /api/profile/avatar` y `/banner`) guardados en `media`; editor de encuadre (`ProfileImageEditor`); borrado del archivo anterior al reemplazar.
- **Amigos**: búsqueda, solicitudes, aceptación, eliminación, notificaciones y campanita con polling. `FriendsPage` es **página completa** con clubes incluidos.
- **Clubes**: crear (público/privado)/unir/salir/eliminar, publicaciones (1000 chars), chat grupal (500 chars, polling 5 s), miembros, borrado por autor o dueño, deep link `?view=clubs&club=<id>`. Clubes privados solo por invitación (`club_invitations`). UI tipo Twitter/X de 3 columnas en escritorio.
- **Notificaciones**: tabla `notifications`, preferencias por categoría, gating en `notifyUser`, marcar leída/todas.
- **Calendario y push**: CRUD de horarios, toggle y edición completa, scheduler cada minuto en `SCHEDULER_TIMEZONE`, Web Push con VAPID, desuscripción en logout, SW con `notificationclick` sanitizado.
- **Premium/pagos**: entitlements, `plans` seed, Mercado Pago (preapproval/webhook firmado/cancelación) y Stripe (checkout/portal/webhook) tras un facade `billingProvider`; UI `PremiumModal` y `useEntitlements`.
- **Chat privado entre amigos** (§12.1): `direct_messages`, `DirectChatModal`, endpoints `/api/social/messages/*`.
- **Ver en conjunto / watch party** (§12.2): `watch_parties` + `watch_party_messages`, `WatchPartyModal`.
- **Listas personalizadas** (§1.6 anterior): `anime_lists`/`anime_list_items`, `AnimeListsModal`, `/api/lists`.
- **Reseñas/notas por anime** (§1.7 anterior): columna `animes.nota`, visible en ficha y perfil público.
- **Publicidad**: campañas, consentimiento y tope de impresiones (`ads_*`); la carga del anuncio ya funciona (fix B1 de `AdSlot`). Falta solo la red real + legal (H3).
- **Infra**: `/ping` y `/health`, arranque degradado con reintentos, CORS, Helmet, rate limit, manejo 400/413/503, PWA con aviso de actualización, reproductor de música.

---

## 3. Funcionalidades a medio terminar

| # | Ítem | Qué falta | Evidencia |
| --- | --- | --- | --- |
| H1 | ~~**Stripe `sync` es no-op**~~ **✅ resuelto (lote 3)** | `stripeProvider.syncSubscription` ahora consulta a Stripe y reconcilia `subscriptions`; `billingProvider.syncSubscription` agrega todos los proveedores configurados cuando no se pide uno explícito. Cubierto por `backend/tests/stripeProvider.test.js`. | `backend/services/stripeProvider.js` (nueva `syncSubscription`), `backend/services/billingProvider.js:72` |
| H2 | **Publicidad** | `AdSlot` ya carga el anuncio (fix B1). Falta integrar una red de anuncios real y la revisión legal antes de habilitar (operativo). | `frontend/src/components/AdSlot.jsx` |
| H3 | **Red publicitaria real** | Falta integrar una red de anuncios y la revisión legal de Términos/Privacidad antes de habilitar. | Operativo / Legal |
| H4 | **Método de pago internacional (MoR)** | Reconcilia solo LatAm vía Mercado Pago. Para cobrar en USD fuera de LatAm falta integrar Paddle/Lemon Squeezy como proveedor nuevo siguiendo el patrón de `mercadoPagoProvider.js`. | Producto |
| H5 | **`features` de entitlements hardcodeado** | `entitlements.features` no se deriva de la tabla `plans`; es un contrato placeholder. | `backend/services/entitlements.js:51-56` |

---

## 4. Bugs y errores — ✅ sin pendientes de código

> Severidad histórica: **Alta** = rompe una feature; **Media** = comportamiento incorrecto o pérdida de datos silenciosa; **Baja** = borde/UX.

**Todos los bugs de §4 quedaron corregidos** en los lotes 1–3, con tests de regresión donde aplicaba:

- **Lote 1** (`afbce960`): cursor de paginación del chat de club; inicialización de `user_stats` en `refreshDerivedStats`; `createAnime` guarda `calificacion`; flag `cancelled` invertido de `AdSlot`; guardia de `AnimeListsModal`; timeout de `api.js` cuando se pasa `signal`; mensaje del 413 (4 MB) y de `searchUsers` (>50).
- **Lote 2** (`540ceb64`): ruta `/uploads` → 503 si cae la DB; logging en `billingController`; JWT legacy valida que el usuario exista (`401 USER_NOT_FOUND`); `isValidEmail` topa a 100; `deleteClub`/`deleteAccount` borran imágenes de club; `createClub` con `media` transaccional; overflow de `title`/`body` en notificaciones (`clampText`); cleanup de `setTimeout`; suma numérica de capítulos; comparación numérica día/hora; guardias `user?.username` y `email.split`; dependencias de `useEffect`.
- **Lote 3** (este commit): los 3 errores de ESLint `no-unused-expressions` que rompían el build (`ProfileImageEditor.jsx`, `ClubsPage.jsx`).

---

## 5. Código muerto y no usado — ✅ resuelto (lote 4)

> Decisión tomada: **eliminar**. Se borraron los archivos 100% muertos y se quitaron los símbolos/estados sin uso listados abajo. §5 queda cerrado.

### 5.1 Archivos completos sin uso en producción — borrados

- `frontend/src/pages/ClubsPage.jsx` (+ `ClubsPage.test.js` + mock en `Dashboard.mobile.test.js`) — lo reemplaza `FriendsPage`.
- `frontend/src/components/SocialModal.jsx` (+ `SocialModal.test.js` + mock en `Dashboard.mobile.test.js`).
- `frontend/src/constants/animeTypes.js` (`ANIME_TYPES` sin referencias).
- `backend/diagnosticoDB.js` (script CLI standalone sin referencias).

### 5.2 Estado / símbolos muertos — eliminados

- `frontend/src/pages/Dashboard.jsx`: estado `showClubs` (siempre `false`) eliminado; props/`setShowClubs` y uso en `isListTab` removidos.
- `frontend/src/pages/FriendsPage.jsx`: imports `MessageSquare`/`Film`, `formatTime` y ref `optionsMenuOpen` removidos.
- `frontend/src/services/api.js`: `authAPI.register`/`authAPI.login` y `adsAPI.getConsent` removidos.
- `frontend/src/hooks/useAuth.js`: ya no retorna `logout`/`getFreshToken`/`error` (y se quitó la lógica interna sin uso).
- `frontend/src/config/firebase.js`: default export `app` removido.
- `frontend/src/serviceWorkerRegistration.js`: export `unregister` y logs de depuración removidos.
- `frontend/src/index.js`: `console.log` de debug removidos.
- `backend/services/imageService.js`: `obtenerImagenAnime` y su export removidos.
- `backend/config/storage.js`: `ensureUploadDirs` y `AVATAR_DIR`/`BANNER_DIR`/`CLUB_AVATAR_DIR`/`CLUB_COVER_DIR` removidos.
- `backend/utils/avatarStorage.js`: `isLocalClubAvatarUrl`/`isLocalClubCoverUrl` y export de `sniffImageType` removidos.
- `backend/services/billingProvider.js`: export `getProviderModule` removido (sigue interno).
- `backend/controllers/listController.js`: re-exports `MAX_*` removidos.
- `backend/routes/adsRoutes.js` + `adsController.getConsent`: `GET /api/ads/consent` removido (sin cliente).

### 5.3 Código duplicado — unificado

- `Dashboard.jsx`: `openSocial` y `openFriends` eran idénticos; quedó un único `openFriends` (usado por Navbar/NotificationBell y `openChat`).

---

## 6. Accesibilidad — ✅ mayormente resuelto (lote 4)

Se creó el hook **`frontend/src/hooks/useModal.js`** (Escape + focus trap con Tab/Shift+Tab + restauración de foco al cerrar) y se adoptó en todos los modales/páginas-overlay:

- **Focus trap + retorno de foco**: ✅ en `AddAnimeModal`, `ImportAnimeModal`, `AnimeDetailsModal`, `AnimeListsModal`, `SeasonModal`, `ProfileEditModal`, `ProfileImageEditor`, `ClubDetailModal`, `ClubEditModal`, `ClubInviteModal`, `PublicProfileModal`, `DirectChatModal`, `WatchPartyModal`, `ScheduleCalendar` (`AddScheduleModal`), `AnimeCard` (overlays de calificar), `FriendsPage` (feed/chat de club), `SettingsPage`.
- **`role="dialog"`/`aria-modal="true"`**: añadidos donde faltaban (`AddAnimeModal`, `ImportAnimeModal`, `AnimeCard`, `AddScheduleModal`, overlays de `FriendsPage`).
- **Escape**: unificado vía `useModal` (incluye `SettingsPage`, `ClubEditModal`, `ProfileEditModal`, `ProfileImageEditor`, `ImportAnimeModal`, `AnimeCard`, `MusicPlayer` vía handler).
- **Labels asociados** (`htmlFor`/`id`): `Login`, `Register`, `ForgotPassword`, `AddAnimeModal`, `ImportAnimeModal`, crear club en `FriendsPage`.
- **`aria-label` en botones solo-icono**: send de `DirectChatModal`/`WatchPartyModal`, close de `ImportAnimeModal`, estrellas/caps/save/menu de `AnimeCard`, acciones de `FriendsPage`, minimizar/cerrar de `MusicPlayer`.
- **`role="alert"`/`role="status"`**: error/aviso en `AnimeDetailsModal`, `AnimeListsModal`, `DirectChatModal`, `WatchPartyModal`, `PublicProfileModal`, `ClubEditModal`, `ClubInviteModal`, `FriendsPage`, `ScheduleCalendar`, `ImportAnimeModal`, `ForgotPassword`.
- **Horas del calendario**: las celdas clickeables ahora son `role="button"` + `tabIndex` + `onKeyDown` (Enter/Espacio).

**Pendiente menor:** el celular del calendario `PremiumModal` no tiene overlay propio (se incrusta en `SettingsPage`), así que hereda el del contenedor.

---

## 7. Cobertura de tests

**Backend (27 archivos `.test.js` + helper `httpTestClient`, `node --test`; 210 tests):** `adsController` (nuevo), `adsService`, `animeCovers`, `animeImport`, `animeSearch`, `auth`, `avatarStorage`, `billingPayload`, `billingProvider`, `billing`, `clubCommunity`, `dbErrors`, `directWatch`, `httpIntegration`, `lists`, `logger`, `mercadoPagoProvider`, `mercadoPagoWebhook`, `notifications`, `profileXp`, `pushSubscription`, `ratingStreaming`, `scheduleController`, `scheduler`, `social`, `stripeProvider`, `validation`.

**Frontend (22 suites, CRA/Jest; 82 tests):** `AddAnimeModal` (+ a11y), `AdSlot`, `AnimeCard`, `AnimeListsModal`, `DetailsAndProfile`, `DirectWatch`, `Filters`, `MobileNav`, `NotificationBell`, `PublicProfileModal`, `ScheduleCalendar`, `SearchAnime`, `Dashboard.mobile`, `Dashboard.nav`, `FriendsPage`, `ProfilePage`, `SettingsPage`, `api`, `importParser`, `navigation`, `user`, `useModal` (nuevo).

**Falta cubrir (prioridad):**
- Backend: `stripeProvider` (🚧 cubierto `syncSubscription`; faltan `checkout.session.completed` / `invoice.payment_failed` y `handleWebhook`), `animeController` CRUD/ownership (incluye `nota`), `notificationController`, `authController` legacy, `imageService` real (`obtenerDatosAnime`/`buscarAnimes`), `pushNotificationService`, `initDatabase` (tablas/migraciones), rate limit.
- Frontend: `Statistics`, `Navbar`, `MusicPlayer`, `PremiumModal`, `ProfileImageEditor`, `ImportAnimeModal`, `SeasonModal`, `AnimeDetailsModal` (nota/reseña).

---

## 8. Deuda técnica y refactors recomendados

1. **Migraciones gestionadas:** `initDatabase.js` corre `ALTER TABLE` en cada arranque; conviene un runner de migraciones versionadas (locks, rollback).
2. **Contratos/constantes compartidos** entre frontend y backend para no duplicar límites de longitud.
3. ~~**Eliminar o reactivar código muerto** de §5.~~ **✅ hecho (lote 4).**
4. ~~**Accesibilidad sistemática** (§6): hook/`Modal` base con `role`, Escape, focus trap y `aria-*`.~~ **✅ hecho (lote 4, vía `useModal`).**
5. **Unificar carga de billing**: `useEntitlements` dispara dos fetches separados en `Dashboard` y `PremiumModal`; cachear/centralizar.
6. ~~**Manejo de errores de DB consistente** en la ruta de media (503) y logging en `billingController`.~~ **✅ hecho (lote 2).**

---

## 9. Roadmap propuesto (end to end)

### Fase A — Correctitud y bugs (corta) — ✅ completada
Editar `por_ver`; finalizar sin calificar; extraer componentes anidados de `ScheduleCalendar`; carrera de clubes/chat; polling de `NotificationBell`; `setTimeout` sin cleanup; colores de hover.

### Fase B — Completar features a medias (media) — ✅ completada
Edición de horarios; géneros; perfil público; búsqueda server-side de clubes; `user_stats`/logros; paginación de notificaciones y clubes; columnas legacy.

### Fase C — Pagos e idempotencia (media) — ✅ código; ⏳ sandbox
`UNIQUE (provider, provider_subscription_id)` + upsert atómico; validar `external_reference`; `payment`/`merchant_order` resuelven la suscripción. **Falta**: prueba E2E en sandbox, precios/trial/reembolsos, términos.

### Fase D — Seguridad e infraestructura (media) — ✅ código
`/health` endurecido; `DB_SSL_STRICT` documentado; rate limits específicos; unicidad de push por `(user_id, endpoint)`; membresía para ver miembros del club.

### Fase E — Deploy y E2E (operativo) — ⏳ pendiente
Redeploy de Render con los commits pendientes; verificar `/health` y tablas nuevas; E2E manual en producción (auth, animes, import, estados, ratings/streaming, perfil/XP, amigos/clubes, notificaciones/calendario, PWA, música); revisar logs.

### Fase F — Backlog de producto (larga)
- ✅ Chat privado entre amigos; ✅ watch party; ✅ búsqueda de animes; ✅ reorganización del menú móvil; ✅ Configuración como página; ✅ subida de avatares/banners; ✅ listas personalizadas; ✅ reseñas/notas; ✅ publicidad funcional (fix B1 de `AdSlot`).
- ⏳ Red publicitaria real + revisión legal.
- ⏳ Método de pago internacional (MoR: Paddle/Lemon Squeezy).
- ⏳ Recomendaciones, deep links nativos (app links) y offline real de datos.

### Fase G — Cierre end-to-end de bugs y deuda — 🟢 casi completa
Objetivo: dejar el repo sin items abiertos de §3, §4, §5 y §6.
1. **Bugs de §4**: ✅ todos resueltos (lotes 1–3). §4 sin pendientes de código.
2. **Stripe `syncSubscription`** (H1): ✅ implementado + sync multi-proveedor + tests.
3. **Eliminar o reactivar** el código muerto de §5: ✅ archivos borrados, símbolos/estado removidos y logs de depuración quitados (lote 4).
4. **Accesibilidad de §6**: ✅ hook `useModal` (Escape + focus trap + restauración de foco) aplicado a todos los modales; labels, `aria-label`, `role="dialog"` y `role="alert"`/`role="status"` (lote 4).
5. **Tests faltantes de §7**: 🟡 parcial (agregados `useModal`, `adsController` y a11y de `AddAnimeModal`; quedan módulos listados en §7).
6. **Deuda técnica de §8**: ⏳ pendiente (empezando por migraciones versionadas; el item 6 ya está hecho).

---

## 10. Elementos operativos / infraestructura

| Ítem | Qué falta | Naturaleza |
|------|-----------|------------|
| Deploy Render/Pages | Verificar y redeployar; confirmar `/health` y tablas nuevas | Configuración de despliegue |
| Pagos sandbox E2E | Alta, autorización, renovación, rechazo, cancelación, webhook duplicado | Operativo / QA |
| Precios/trial/reembolsos y Términos/Privacidad | Definir y publicar | Operativo / Legal |
| Red publicitaria real | Integrar red de anuncios + revisión legal | Operativo / Legal |
| Método de pago internacional (MoR) | Paddle o Lemon Squeezy | Desarrollo |

---

## 11. Comandos de verificación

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

## 12. Riesgos y notas operativas

- **No** probar auth/borrado de cuenta ni pagos contra datos de producción sin cuenta de prueba y backup previo.
- Antes de aplicar migraciones aditivas, backup de la DB y confirmar que la versión de MySQL/TiDB soporta las FK usadas.
- La integración de pagos ya está desplegada pero **apagada**: no habilitar cobros ni anuncios sin credenciales, términos, privacidad/consentimiento y validación sandbox.
- El build local puede fallar con `npm run build` por permisos de `node_modules/.bin/react-scripts`; usar el comando con `node` directo (documentado arriba). En CI funciona porque reinstala dependencias.
- Las migraciones nuevas (`UNIQUE` de `subscriptions`, `UNIQUE (user_id, endpoint)` de push, `schedule_notifications`) se aplican en el arranque; si hubiera duplicados históricos, el `ALTER` se registra como advertencia y continúa.
- El frontend elige portadas en runtime (AniList/Jikan); si la API externa falla, se conserva el placeholder.

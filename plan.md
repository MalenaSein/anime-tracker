# Plan de auditoría y correcciones — Anime Tracker

Fecha: 2026-12-27.
Alcance: revisión completa de `backend/` y `frontend/src/`, esquema de base de datos, tests y build de producción. No se ejecutaron pruebas E2E contra la base de producción ni pagos reales.

Este documento reemplaza la versión anterior. Es un inventario vivo de: funcionalidades **completas**, funcionalidades **a medio terminar**, **bugs**, **código muerto**, accesibilidad pendiente, cobertura de tests y roadmap **end to end**.

> **Nota de mantenimiento:** la versión anterior de este documento quedó desfasada (contaba `164` tests backend y `33` frontend, y referenciaba componentes que ya no existen como `ProfileModal.jsx`). Esta versión refleja el estado real del código en el commit `HEAD`.

---

## 1. Estado actual verificado

| Ítem | Estado |
| --- | --- |
| Commit | `e188c621` (`feat(perfil): boton volver al listado en escritorio`) |
| Tests backend | **188/188 pasan** (`npm --prefix backend test`) |
| Tests frontend | **57/57 pasan**, 17 suites (`CI=true node node_modules/react-scripts/bin/react-scripts.js test --watchAll=false`) |
| Build local | OK — `main.3c93ab23.js` + `main.87b15067.css` |
| Rama | `main` |
| Deploy Render / Pages | **Por verificar** (no comprobado en esta auditoría; la sección §1 de la versión previa con commits `5d8e0a19` y similares quedó obsoleta) |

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
- **Perfil/XP/logros**: `user_profiles`, `user_stats`, `xp_events`, 10 logros seed, avatar/banner por URL o subida, bio, color, favorito, privacidad; borrado en cascada.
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
- **Publicidad**: campañas, consentimiento y tope de impresiones (`ads_*`); **ver bug B1** (la carga está rota).
- **Infra**: `/ping` y `/health`, arranque degradado con reintentos, CORS, Helmet, rate limit, manejo 400/413/503, PWA con aviso de actualización, reproductor de música.

---

## 3. Funcionalidades a medio terminar

| # | Ítem | Qué falta | Evidencia |
| --- | --- | --- | --- |
| H1 | **Stripe `sync` es no-op** | `POST /api/billing/sync` solo reconcilia Mercado Pago; para Stripe `billingProvider.syncSubscription` devuelve `{ synced: false }` porque el módulo no implementa `syncSubscription`. La UI lo llama igual (`PremiumModal.jsx:122`, `Dashboard.jsx:74`). | `backend/services/billingProvider.js:70-76`, `backend/services/stripeProvider.js:309-317` |
| H2 | **Publicidad rota** | `AdSlot` nunca carga el anuncio ni pide consentimiento por un flag invertido (bug B1). Campañas/consentimiento/tope están en el backend pero la UI no los usa en la práctica. | `frontend/src/components/AdSlot.jsx:24` |
| H3 | **Red publicitaria real** | Falta integrar una red de anuncios y la revisión legal de Términos/Privacidad antes de habilitar. | Operativo / Legal |
| H4 | **Método de pago internacional (MoR)** | Reconcilia solo LatAm vía Mercado Pago. Para cobrar en USD fuera de LatAm falta integrar Paddle/Lemon Squeezy como proveedor nuevo siguiendo el patrón de `mercadoPagoProvider.js`. | Producto |
| H5 | **`features` de entitlements hardcodeado** | `entitlements.features` no se deriva de la tabla `plans`; es un contrato placeholder. | `backend/services/entitlements.js:51-56` |

---

## 4. Bugs y errores

> Severidad: **Alta** = rompe una feature; **Media** = comportamiento incorrecto o pérdida de datos silenciosa; **Baja** = borde/UX.

### 4.1 Backend

| Sev | Bug | Evidencia |
| --- | --- | --- |
| Media | **Cursor de paginación de chat de club roto**: `page.reverse()` se evalúa **antes** de `nextCursor: page[page.length-1].id`, así que `nextCursor` devuelve el id **más nuevo** de la página en vez del más viejo. Un cliente que pagine con `before=nextCursor` repite la misma página (loop). `getDirectMessages` lo hace bien (calcula el cursor antes de `reverse`). | `backend/controllers/socialController.js:1111-1117` |
| Media | **Título/cuerpo de notificación sin validar**: `createNotification` inserta `title`/`body` sin truncar. `notifications.title` es `VARCHAR(150)` y `body` `VARCHAR(500)`; títulos con nombre de anime (hasta 255) pueden exceder y fallar en modo estricto. El error lo traga `notifySafely`/try-catch, así que la notificación **se pierde en silencio** mientras la acción sí ocurre. | `backend/services/notificationService.js:121-137`, `initDatabase.js:835-836`, `socialController.js:1647` |
| Media | **Stats derivados no se inicializan**: `refreshDerivedStats` hace `UPDATE user_stats ... WHERE user_id = ?` pero nunca `INSERT`. Un usuario nuevo que crea un anime **antes** de abrir el perfil queda con `episodes_watched`/`animes_completed` en 0 (y logros derivados sin desbloquear) hasta que corre `getMyProfile`/`awardXp`. | `backend/services/xpService.js:150-158`, `backend/controllers/animeController.js:122-129` |
| Bajo-Medio | **`createAnime` ignora `calificacion`**: el `INSERT` omite la columna, mientras `updateAnime` y `normalizeAnimeImport` la aceptan. Un cliente que manda rating al crear recibe `201` y el rating se descarta. | `backend/controllers/animeController.js:190` vs `:267`, `utils/animeImport.js:50-55` |
| Bajo-Medio | **JWT legacy no verifica que el usuario exista**: a diferencia del path Firebase, un token de una cuenta borrada sigue válido 7 días; los endpoints de escritura caen en FK error no mapeado → 500 genérico. | `backend/middleware/authMiddleware.js:220-239` |
| Baja | **Fila `media` fuera de transacción**: `saveImage` usa el pool (`db.query`), no la conexión transaccional. En `createClub`, si la transacción hace rollback tras guardar la imagen, queda una fila `media` huérfana. | `backend/utils/avatarStorage.js:74-84`, `backend/controllers/socialController.js:531-546` |
| Baja | **Blobs huérfanos al borrar**: `deleteClub` y `deleteAccount` no eliminan las filas `media` de las imágenes de club; `deleteAccount` solo limpia avatar/banner personales. | `backend/controllers/socialController.js:735-757`, `backend/controllers/authController.js:230-236` |
| Baja | **Límite de body inconsistente**: `express.json({ limit: '4mb' })` pero el handler 413 dice "máximo 2 MB". | `backend/app.js:69` vs `:281` |
| Baja | **Ruta de media devuelve 500 ante caída de DB** en vez de 503 como el resto de la API. | `backend/app.js:98-101` |
| Baja | **Errores de billing no se loguean**: `createCheckout`/`createPortal`/`sync`/`webhook` tragan el error sin `logger`, a diferencia del resto de controllers. | `backend/controllers/billingController.js:57-93` |
| Baja | **Email sin tope de longitud**: `isValidEmail` no limita y `usuarios.email` es `VARCHAR(100)`; un email >100 pasa validación y falla/trunca en DB. | `backend/utils/validation.js:9-10`, `initDatabase.js` |
| Baja | **Mensaje engañoso en `searchUsers`**: rechaza `>50` con el texto "Ingresá al menos 2 caracteres". | `backend/controllers/socialController.js:200-202` |

### 4.2 Frontend

| Sev | Bug | Evidencia |
| --- | --- | --- |
| Alta | **`AdSlot` nunca carga el anuncio**: `let cancelled = true` (invertido). El IIFE `await`ea el fetch y luego `if (cancelled) return` sale **siempre** (el cleanup, que pone `cancelled = false`, corre después). El resto de componentes inicializa `cancelled = false`. | `frontend/src/components/AdSlot.jsx:24-36` |
| Media | **`AnimeListsModal` sin guardia**: `handleCreate` hace `setSelected(created)` y luego se renderiza `selected.animes.length`; si la respuesta de creación no trae `animes`, lanza `Cannot read properties of undefined`. Otros usos guardan con `selected?.animes \|\| []`. | `frontend/src/components/AnimeListsModal.jsx:81,291` |
| Baja-Medio | **`useEffect` con dependencias incompletas**: `FriendsPage` (`loadClubs`) y `WatchPartyModal` (`friend`) → riesgo de closure obsoleto (warning de ESLint). | `frontend/src/pages/FriendsPage.jsx:303`, `frontend/src/components/WatchPartyModal.jsx:45` |
| Baja-Medio | **Timeout de `api.js` anulado si se pasa `signal`**: se crea un `AbortController` para timeout, pero si el caller pasa `options.signal`, `fetch` usa ese signal y el abort del timeout nunca aplica. | `frontend/src/services/api.js:74-83` |
| Baja | **`setTimeout` sin cleanup**: reconcile de entitlements en `Dashboard` (4 s) y delay del menú de `AnimeCard` (~50 ms) pueden ejecutar tras desmontar. | `frontend/src/pages/Dashboard.jsx:76`, `frontend/src/components/AnimeCard.jsx:135` |
| Baja | **Suma frágil de capítulos**: `anime.capitulos_vistos + delta` concatena si el valor llega como string (import/TSV). | `frontend/src/components/AnimeCard.jsx:73-74` |
| Baja | **Comparación estricta de día/hora**: `getSchedulesForCell` usa `===` con `day`/`hour`; si el backend los devuelve como string, no renderiza horarios. | `frontend/src/components/ScheduleCalendar.jsx:853-855` |
| Baja | **`user.username` sin guardia**: `ProfilePage` y `ProfileEditModal` asumen `user` no nulo. | `frontend/src/pages/ProfilePage.jsx:51`, `frontend/src/components/ProfileEditModal.jsx:7` |
| Baja | **`firebaseUser.email.split('@')` sin guardia**: lanza si el provider no devuelve email. | `frontend/src/App.js:31,131` |
| Baja | **Errores de lint (`no-unused-expressions`)**: `event.currentTarget.setPointerCapture?.(...)` y `chatEndRef.current?.scrollIntoView?.(...)` marcados como Error por la config de ESLint del proyecto. | `frontend/src/components/ProfileImageEditor.jsx:130`, `frontend/src/pages/ClubsPage.jsx:240,246` |

---

## 5. Código muerto y no usado (documentado; decidir borrar o reactivar)

> Decisión acordada: **documentar para decidir luego**, no eliminar todavía.

### 5.1 Archivos completos sin uso en producción

| Archivo | Notas |
| --- | --- |
| `frontend/src/pages/ClubsPage.jsx` | ~1182 líneas. Ya **no se importa** en producción (lo reemplazó `FriendsPage`); solo lo referencia `ClubsPage.test.js` y un mock en `Dashboard.mobile.test.js`. |
| `frontend/src/components/SocialModal.jsx` | ~472 líneas. Ya **no se importa** en producción; solo `SocialModal.test.js` y mock en `Dashboard.mobile.test.js`. |
| `frontend/src/constants/animeTypes.js` | `ANIME_TYPES` sin ninguna referencia. |
| `backend/diagnosticoDB.js` | Script CLI standalone (usa `console.*`), no está en ningún `package.json` ni referenciado. |

### 5.2 Estado / símbolos muertos

| Ubicación | Ítem |
| --- | --- |
| `frontend/src/pages/Dashboard.jsx:36` | `showClubs` nunca se pone en `true` (`setShowClubs(true)` no existe); a `MobileNav` se le pasa `showClubs={showFriends}`. |
| `frontend/src/pages/FriendsPage.jsx:4` | Imports sin usar `MessageSquare`, `Film`; `formatTime` definido y sin usar; ref `optionsMenuOpen` sin usar. |
| `frontend/src/services/api.js:132-142` | `authAPI.register`/`authAPI.login` nunca consumidos (login usa Firebase). |
| `frontend/src/services/api.js:275` | `adsAPI.getConsent` nunca consumido. |
| `frontend/src/hooks/useAuth.js` | `logout`, `getFreshToken`, `error` retornados y nunca consumidos. |
| `frontend/src/config/firebase.js:27` | Default export `app` sin importar. |
| `frontend/src/serviceWorkerRegistration.js:89` | `unregister()` exportado; solo se llama `register()`. |
| `backend/services/imageService.js:116-119,276` | `obtenerImagenAnime` definido/exportado, nunca importado. |
| `backend/config/storage.js` | `ensureUploadDirs` y `AVATAR_DIR`/`BANNER_DIR`/`CLUB_AVATAR_DIR`/`CLUB_COVER_DIR` sin usar (imágenes en `media`). |
| `backend/utils/avatarStorage.js:118-124,172-178` | `isLocalClubAvatarUrl`, `isLocalClubCoverUrl`, export de `sniffImageType` sin usar. |
| `backend/services/billingProvider.js:102` | Export `getProviderModule` solo uso interno. |
| `backend/controllers/listController.js:245-247` | Exports `MAX_LISTS_PER_USER`/`MAX_LIST_ITEMS`/`MAX_LIST_NAME` sin importar. |
| `backend/routes/adsRoutes.js:6` | `GET /api/ads/consent` sin consumidor en el frontend. |

### 5.3 Código duplicado

- `frontend/src/pages/Dashboard.jsx:106-115` (`openSocial`) y `:117-126` (`openFriends`) son idénticos.

---

## 6. Accesibilidad pendiente

- **Labels sin `htmlFor`/`id`**: `Login.jsx`, `Register.jsx`, `ForgotPassword.jsx`, `AddAnimeModal.jsx`, `ImportAnimeModal.jsx`, `ScheduleCalendar.jsx` (selects de horario), `FriendsPage.jsx` (crear club).
- **Sin `role="dialog"`/`aria-modal`**: `AddAnimeModal.jsx`, `ImportAnimeModal.jsx`, `ScheduleCalendar.jsx` (`AddScheduleModal`), `AnimeCard.jsx` (overlays de calificar).
- **Sin manejo de Escape**: `ImportAnimeModal.jsx`, `ProfileEditModal.jsx`, `ProfileImageEditor.jsx`, `ClubEditModal.jsx`, `SettingsPage.jsx` (y su `PremiumModal`).
- **Botones solo-icono sin `aria-label`**: cierre de `ImportAnimeModal`, chevrons de `ScheduleCalendar`, estrellas del modal de calificar en `AnimeCard`, minimizar/cerrar de `MusicPlayer`.
- **Contenedores de error/éxito sin `role="alert"`/`role="status"`**: `AnimeDetailsModal`, `AnimeListsModal`, `FriendsPage`, `ClubsPage` (muerto), `DirectChatModal`, `WatchPartyModal`, `PublicProfileModal`, `ClubEditModal`, `ClubInviteModal`.
- **Sin focus trap ni retorno de foco** al cerrar modales (sistémico).
- **Logs de depuración en consola**: `index.js` y `serviceWorkerRegistration.js` (mensajes con emoji); revisar si se mantienen.

---

## 7. Cobertura de tests

**Backend (26 archivos, `node --test`):** `adsService`, `animeCovers`, `animeImport`, `animeSearch`, `auth`, `avatarStorage`, `billingPayload`, `billingProvider`, `billing`, `clubCommunity`, `dbErrors`, `directWatch`, `httpIntegration`, `lists`, `logger`, `mercadoPagoProvider`, `mercadoPagoWebhook`, `notifications`, `profileXp`, `pushSubscription`, `ratingStreaming`, `scheduleController`, `scheduler`, `social`, `validation` (+ helper `httpTestClient`).

**Frontend (17 suites, CRA/Jest):** `AddAnimeModal`, `AnimeCard`, `AnimeListsModal`, `DetailsAndProfile`, `DirectWatch`, `MobileNav`, `NotificationBell`, `PublicProfileModal`, `ScheduleCalendar`, `SearchAnime`, `SocialModal`, `ClubsPage`, `Dashboard.mobile`, `FriendsPage`, `ProfilePage`, `SettingsPage`, `importParser`.

**Falta cubrir (prioridad):**
- Backend: `stripeProvider` (ramas `checkout.session.completed` / `invoice.payment_failed` y `syncSubscription`), `animeController` CRUD/ownership (incluye `nota` y el bug de `calificacion`), `notificationController` y overflow de `title`/`body`, `adsController`, `authController` legacy, `imageService` real (`obtenerDatosAnime`/`buscarAnimes`), `pushNotificationService`, `initDatabase` (tablas/migraciones), cursor de `getClubMessages` (bug B1), `refreshDerivedStats` sin fila (B2), rate limit.
- Frontend: `AdSlot` (bug B1), `Filters`, `Statistics`, `Navbar`, `MusicPlayer`, `PremiumModal`, `ProfileImageEditor`, `AddAnimeModal` (a11y), `ImportAnimeModal`, `SeasonModal`, `NotificationButton`, `AnimeDetailsModal` (nota/reseña), `PublicProfileModal` (ya cubierto).

---

## 8. Deuda técnica y refactors recomendados

1. **Migraciones gestionadas:** `initDatabase.js` corre `ALTER TABLE` en cada arranque; conviene un runner de migraciones versionadas (locks, rollback).
2. **Contratos/constantes compartidos** entre frontend y backend para no duplicar límites de longitud.
3. **Eliminar o reactivar código muerto** de §5 (decidir por archivo; hoy rompe/cubre nada).
4. **Accesibilidad sistemática** (§6): un componente `Modal` base con `role`, Escape, focus trap y `aria-*` reduciría la deuda de forma transversal.
5. **Unificar carga de billing**: `useEntitlements` dispara dos fetches separados en `Dashboard` y `PremiumModal`; cachear/centralizar.
6. **Manejo de errores de DB consistente** en la ruta de media (503) y logging en `billingController`.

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
- ✅ Chat privado entre amigos; ✅ watch party; ✅ búsqueda de animes; ✅ reorganización del menú móvil; ✅ Configuración como página; ✅ subida de avatares/banners; ✅ listas personalizadas; ✅ reseñas/notas.
- ⏳ Publicidad funcional (fix B1) + red real + legal.
- ⏳ Método de pago internacional (MoR: Paddle/Lemon Squeezy).
- ⏳ Recomendaciones, deep links nativos (app links) y offline real de datos.

### Fase G — Cierre end-to-end de bugs y deuda (nueva) — ⏳ pendiente
Objetivo: dejar el repo sin items abiertos de §3, §4, §5 y §6.
1. **Bugs de §4**: `AdSlot` (B1), cursor de chat de club (B1 backend), overflow de notificaciones, inicialización de `user_stats`, `calificacion` en `createAnime`, verificación de usuario en JWT legacy, `media` transaccional y borrado de blobs, mensaje 413, 500→503 en media, logging de billing, guardias de `user.username`/`email.split`, timeouts.
2. **Stripe `syncSubscription`** o deshabilitar el botón de sync para Stripe (H1).
3. **Eliminar o reactivar** el código muerto de §5 (decisión por archivo) y quitar logs de depuración.
4. **Accesibilidad de §6**: labels, `role="dialog"`, Escape, focus trap, `role="alert"`.
5. **Tests faltantes de §7** (empezando por las regresiones de los bugs de arriba).
6. **Deuda técnica de §8** (empezando por migraciones versionadas).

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

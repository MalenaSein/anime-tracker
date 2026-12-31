# Ryoiki

Aplicación web para gestionar tu colección de anime: estados, capítulos vistos, calificaciones, estadísticas, calendario de emisión y notificaciones push.

- **Frontend:** React (Create React App), Firebase Auth, PWA con Service Worker (offline solo del shell).
- **Backend:** Node.js + Express, MySQL/TiDB, Firebase Admin, Web Push.
- **Deploy:** frontend en GitHub Pages (`https://ryoiki.com.ar`), backend en Render (`https://api.ryoiki.com.ar`).

## Estructura

```
backend/   API Express + MySQL + scheduler de notificaciones
frontend/  SPA React + PWA
```

## Requisitos

- Node.js 20+
- MySQL 8+ o TiDB (verificar que la versión soporte las tablas/FK actuales)
- Proyecto de Firebase con Authentication habilitado
- Claves VAPID para Web Push

## Configuración local

### Backend

```bash
cd backend
npm install
cp .env.example .env
# completar DB_*, JWT_SECRET, FIREBASE_* y VAPID_*
npm run dev
```

Si no configurás Firebase Admin, el backend inicia igual y solo acepta JWT legacy
(si `JWT_SECRET` está configurado; si falta, los endpoints legacy responden 503).
En desarrollo podés poner el service account en `backend/firebase-service-account.json`
(está ignorado por git).

En Render, verificá que `DB_NAME` apunte a una base de usuario (por ejemplo `test`),
no a una base de sistema como `sys`. El estado se puede consultar en `GET /health`:
debe responder 200 con `db.ready: true`.

### Frontend

```bash
cd frontend
npm install
cp .env.example .env
# completar REACT_APP_API_URL y REACT_APP_FIREBASE_*
npm start
```

## Deploy

- **Backend (Render):** definir las variables de `backend/.env.example` (incluidas las
  de pagos si se habilitan) y registrar el webhook del proveedor apuntando a
  `https://api.ryoiki.com.ar/api/billing/webhook/<proveedor>` (`mercadopago` o `stripe`). El endpoint `GET /ping` sirve para mantenerlo
  despierto con UptimeRobot.
  - Si el servicio usa la raíz del repo: build `npm install`, start `npm start`.
    El `postinstall` de la raíz instala las dependencias de `backend/`.
  - Si el servicio usa `backend/` como Root Directory: build `npm ci`, start `npm start`.
  - Custom domain: agregar `api.ryoiki.com.ar` en Render y crear el `CNAME` correspondiente en el DNS.
- **Frontend (GitHub Pages):** el workflow `.github/workflows/deploy.yml` compila y
  publica `frontend/build`. Requiere los secrets `REACT_APP_FIREBASE_*`.
  - Custom domain: `ryoiki.com.ar` en Settings → Pages, con registros `A` en el apex (NIC.ar)
    y `CNAME` para `www`. En Firebase Console, agregar `ryoiki.com.ar` a los dominios autorizados.

### Persistencia de imágenes

Las imágenes subidas (foto de perfil, banner e imágenes de clubes) se guardan **en la base
de datos** (tabla `media`, columnas `path`/`mime`/`bytes`) y se sirven desde
`GET /uploads/:folder/:file`. Así sobreviven a los deploys/reinicios aunque el hosting tenga
filesystem efímero (p. ej. Render free), sin necesidad de discos ni storage externo.

- La ruta pública sigue siendo `/uploads/<carpeta>/<archivo>`, así que el frontend no cambia.
- Al reemplazar o quitar una imagen, se borra su fila en `media`.
- La tabla `media` se crea automáticamente al iniciar el backend (`initDatabase`).
- Nota: las imágenes subidas **antes** de este cambio (que estaban solo en disco) no se
  recuperan; hay que volver a subirlas una vez.

## Importar animes en lote

La app tiene un botón **Importar lista** en el dashboard. Acepta:

- El archivo `imports/animes.json` (formato `{ "animes": [...] }`, ya incluye portadas de AniList).
- La lista original separada por tabs (también como archivo `.tsv` o `.txt`):
  `id, nombre, tipo, estado, rating, capítulos`.
- Rating en la lista TSV: estrellas (`⭐`) o un número entero de 0 a 5. Vacío = sin calificar.

Límites: hasta 500 animes por importación y cuerpo JSON de hasta 2 MB.
Los animes que ya existen en la cuenta se omiten automáticamente. Si el JSON trae
`imagen_url`, la importación también actualiza la portada de los animes existentes.
Al importar o crear/editar animes, las portadas faltantes se resuelven automáticamente
(primero el catálogo incluido y luego AniList/Kitsu). La importación responde sin esperar
a las APIs externas: el frontend refresca los primeros lotes y el scheduler del backend
sigue completando el resto en segundo plano, aunque cierres la app. Los fallos de
AniList/Kitsu se reintentan con backoff creciente (`metadata_attempts`/`metadata_retry_at`)
y los 429/5xx tienen reintentos cortos antes de pasar al fallback. El botón manual de
portadas fue eliminado.
La opción **Reemplazar mi lista actual** borra todos los animes y horarios antes de
importar (se ejecuta en una transacción: si algo falla, no borra nada).
Los errores de importación se muestran en el modal.

## Acciones sobre cada anime

Además de editar, eliminar y avanzar capítulos, el menú de cada anime permite **Mover a Por Ver**
(desde cualquier otro estado), **Empezar a ver**, **Abandonar**, **Retomar**,
**Finalizar** con calificación, **Nueva Temporada** y abrir **Ver detalle del anime**. La búsqueda
externa en Google fue retirada del menú y de la lista. El contador de capítulos se actualiza de
forma optimista al instante y el backend ya no consulta portadas externas al actualizar capítulos.
No se permiten animes repetidos en la lista del mismo usuario: al crear o renombrar con un nombre
que ya existe (sin distinguir mayúsculas ni espacios al inicio/final) el backend responde `409`.

## Búsqueda de animes

La pestaña **Buscar** (en la barra de categorías del dashboard) consulta el catálogo de
**AniList** (con **Jikan/MyAnimeList** como respaldo) y muestra resultados con portada,
**puntuación** (escala 0–10), géneros, episodios, formato, año y sinopsis. Cada resultado
se puede **Agregar** a la lista (entra en estado `viendo`); si el anime ya está en tu lista
el botón muestra **En tu lista**.

- Endpoint: `GET /api/animes/search?q=<término>` (autenticado, término ≤100 caracteres).
- Los resultados se **cachean 5 minutos** por término y el endpoint tiene su propio
  **rate limit** (60 peticiones cada 15 min) para no saturar las APIs externas.

## Calificaciones y streaming

Desde el menú de cada anime, **Ver detalle del anime** abre una ficha con portada, estado, tipo,
capítulos vistos, calificación general, géneros, fechas y streaming guardado, además de:

- Elegir el servicio (Crunchyroll, Netflix, Prime Video, Disney+, Max, Apple TV+ u Otro)
  y, opcionalmente, pegar la URL `https://` exacta donde se ve el anime. El servicio
  alcanza para guardar la fuente preferida por anime.
- Calificar temporadas y episodios con 1 a 5 estrellas, editar la nota y quitarla.
   La calificación general del anime (`calificacion`) se mantiene aparte.

Las notificaciones de calendario (campanita, toast in-app y push) abren la URL de
streaming guardada si existe; si solo se eligió el servicio, abren su URL principal
(`streaming_services.url_home`, por ejemplo `https://www.crunchyroll.com`). Si no hay
servicio configurado, caen al calendario de la app (`?view=calendar`). El Service
Worker solo acepta URLs `http(s)` y descarta cualquier otro esquema.

## Perfil, XP y logros

En **Mi Perfil → Perfil y progreso** se puede editar avatar por URL `https://`, bio
(hasta 160 caracteres), color de acento, anime favorito y visibilidad del perfil
(privado por defecto; el perfil público se consulta en `GET /api/profile/:username`).
Sin Storage primero: el avatar es una URL externa validada, no se suben archivos.

Las acciones otorgan XP con tope diario e idempotencia por anime/temporada/episodio
(completar, calificar, guardar streaming). Cada 100 XP sube un nivel; los logros
iniciales se desbloquean una sola vez y dan XP extra. Incluye logros de **temporada
actual**: al agregar un anime se guarda su temporada de emisión (`season`/`season_year`
desde AniList/Jikan, con backfill en `POST /api/animes/refresh-covers`) y se otorgan
logros por tener 1, 3, 5 animes de la temporada en curso o completar uno. Todos estos
datos se eliminan en cascada al borrar la cuenta.

## Premium, pagos y anuncios

La monetización sigue apagada por defecto (`BILLING_ENABLED=false`, `ADS_ENABLED=false`):
sin variables configuradas no hay cobros ni anuncios reales y `/api/billing/checkout`
responde `503 BILLING_DISABLED`. El backend expone `GET /api/billing/me` (entitlements
también en `/auth/me`), `GET /api/billing/plans`, `POST /api/billing/checkout`,
`POST /api/billing/portal` y `POST /api/billing/webhook`.

### Mercado Pago (proveedor por defecto, recomendado para Argentina)

Stripe no permite abrir cuentas locales a empresas argentinas; por eso el proveedor por
defecto es **Mercado Pago Suscripciones** (`preapproval` sin plan asociado):

1. En Mercado Pago Developers crear una aplicación, obtener el `Access Token` y la
   `Webhook secret` (clave secreta). En producción usar credenciales de producción.
2. Definir en Render:
   - `BILLING_ENABLED=true`
   - `BILLING_PROVIDER=mercadopago`
   - `MERCADOPAGO_ACCESS_TOKEN=APP_USR-...` (o `TEST-...` para sandbox)
   - `MERCADOPAGO_WEBHOOK_SECRET=...`
   - `PUBLIC_APP_URL=https://ryoiki.com.ar/`
   - `PREMIUM_PRICE_CENTAVOS` y `PREMIUM_CURRENCY=ARS` (por ejemplo `499900` = ARS 4.999)
   - Opcional: `MERCADOPAGO_SANDBOX=true` para forzar `sandbox_init_point`; también se
     detecta automáticamente si el token empieza con `TEST-`.
3. Registrar el webhook `https://TU-BACKEND/api/billing/webhook/mercadopago` con los eventos de
   **suscripciones** (`subscription_preapproval` y `subscription_authorized_payment`) y de
   **pagos** (`payment`). El backend valida `x-signature` / `x-request-id` contra `data.id` y
   deduplica eventos en `billing_events`. Los eventos `payment`/`merchant_order` se resuelven
   a su suscripción (`/v1/payments`, `/merchant_orders` o `/preapproval/search` por
   `external_reference`) para que el cobro también active Premium.
4. Reiniciar el backend para que `initDatabase.js` actualice el precio/moneda del plan
   Premium en la tabla `plans`; el checkout crea una suscripción `pending` y redirige al
   `init_point` de Mercado Pago. Al autorizar el pago, el webhook actualiza `subscriptions`
   a `active`. Pausa/cancelación o pago rechazado revocan Premium (no se otorga período
   de gracia).
5. `POST /api/billing/checkout` devuelve `{ url, id }`; `POST /api/billing/portal` para
   Mercado Pago cancela la suscripción activa (`PUT /preapproval/{id}` con `status: cancelled`)
   y actualiza la base local. El frontend pide confirmación antes de cancelar.
6. Probar en sandbox con usuario de prueba: alta, autorización, renovación, pago rechazado,
   cancelación desde la app y cancelación desde Mercado Pago (webhook). En Argentina se
   elimina el query param `activation` del `init_point` por una incidencia conocida de MLA.

`GET /api/billing/plans` informa `billingEnabled`, `billingConfigured`, `billingProvider`
y `plans` para que la UI muestre si faltan variables o si los pagos están apagados.

### Stripe (opcional, solo cuentas/empresas en países soportados)

La integración Stripe (Checkout + Customer Portal + webhooks) sigue disponible si se opera
con una entidad de EE. UU. u otro país soportado por Stripe; no sirve para una empresa
argentina local. Para usarla: `BILLING_ENABLED=true`, `BILLING_PROVIDER=stripe`,
`STRIPE_SECRET_KEY`, `STRIPE_PRICE_PREMIUM`, `STRIPE_WEBHOOK_SECRET`, `PUBLIC_APP_URL`, y
registrar el webhook con `checkout.session.completed`, `customer.subscription.created`,
`customer.subscription.updated`, `customer.subscription.deleted`, `invoice.payment_failed`
e `invoice.paid` (o `invoice.payment_succeeded`), estos últimos para los correos de renovación.

El frontend usa `useEntitlements`, abre el checkout desde el panel **Premium** del perfil,
permite cancelar/gestionar la suscripción y muestra el estado de configuración. `AdSlot`
no renderiza nada mientras `adsEnabled` sea falso.

### Emails de suscripción (Resend)

Los cambios de estado de la suscripción disparan correos transaccionales con **Resend**
(HTML inline, en el idioma del usuario):

- **Alta Premium**: al pasar de gratis/cancelado/pago fallido a `active`/`trialing`.
- **Renovación**: en cada cobro recurrente exitoso (Stripe `invoice.paid`/`invoice.payment_succeeded`
  con `billing_reason = subscription_cycle`; Mercado Pago `authorized_payment`, o `payment`
  cuando ya había una suscripción activa).
- **Pago fallido**: al pasar a `past_due`.
- **Cancelación**: al pasar a `canceled`.
- **Recordatorio de vencimiento**: un correo diario a quienes están a punto de renovar
  (`RENEWAL_REMINDER_DAYS`, por defecto 3).

Para activarlos:

1. Creá una cuenta en Resend y **verificá el dominio** (DKIM/SPF).
2. Definí `RESEND_API_KEY` y `EMAIL_FROM` (con el dominio verificado, ej.
   `Ryoiki <premium@ryoiki.com.ar>`). Opcional: `EMAIL_REPLY_TO`.
3. Sin estas variables los correos se omiten (no rompen los webhooks).

Los correos se envían **fuera de la transacción** del webhook y en modo *best-effort*: si
Resend falla, se registra y el webhook sigue OK. La tabla `email_events` evita reenvíos
(idempotencia por suscripción/período) y sirve de auditoría. El envío usa `idempotencyKey`
de Resend como segunda barrera. `GET /health` expone `email.configured`.

El recordatorio diario corre dentro del proceso (10:00, `SCHEDULER_TIMEZONE`) y también se
dispara desde `POST /api/internal/run-scheduler` para hosts que suspenden el servicio.

## Amigos, clubes y notificaciones

En **Amigos** (ícono de comunidad en la barra superior, desde el menú o el modal de amigos) se puede
buscar usuarios por nombre, enviar solicitudes de amistad, aceptar/rechazar solicitudes y eliminar amigos.

Los **Clubes** se abren en una **página separada** (ícono de clubes en la barra superior, menú de usuario,
menú móvil o botón **Ir a Clubes** del modal de amigos). La página usa un diseño tipo Twitter/X de tres
columnas en escritorio (lista y búsqueda de clubes a la izquierda, feed del club al centro y comunidad/reglas
a la derecha); en móvil alterna entre la lista y el detalle del club. Allí se puede:

- Crear clubes **públicos o privados** (con nombre y descripción), buscar clubes, unirse, salir y ver sus miembros; el dueño puede eliminar el club. La barra lateral separa **Mis clubes** de los **Clubes públicos**; los clubes privados se muestran con un candado y solo aparecen para sus miembros.
- Los clubes privados **solo se pueden unir por invitación**: el dueño invita por nombre de usuario y el invitado recibe una notificación y la acepta o rechaza desde la sección **Invitaciones** de la página de clubes.
- Dentro de cada club unido hay pestañas de **Publicaciones** (texto de hasta 1000 caracteres), **Chat grupal** (mensajes de hasta 500 caracteres, con actualización automática cada 5 s) y **Miembros**. Solo los miembros pueden leer y publicar; el autor de cada publicación/mensaje o el dueño del club pueden eliminarla.
- Abrir un club público directamente con `?view=clubs&club=<id>` (por ejemplo, desde una notificación de club). Los clubes privados solo son accesibles tras aceptar la invitación.

Las notificaciones de amistad, publicaciones de club, invitaciones a clubes y chat grupal se pueden
activar o desactivar por categoría en **Configuración → Notificaciones** (dentro del perfil).
Las preferencias se guardan en `notification_settings`; si no hay fila para el usuario, todas las
categorías están activas por defecto.
El calendario también respeta su preferencia (`calendar_enabled`). Al tocar una notificación de amigo
se abre **Amigos**; al tocar una de club se abre la página de **Clubes** en ese club; al tocar una de
calendario se abre el servicio de streaming configurado para ese anime o su home (o el calendario si
no hay ninguno). Las notificaciones push siguen dependiendo además de activar Web Push desde el menú de usuario. En mensajes privados la
notificación muestra el avatar de quien escribe; en notificaciones de club muestra el avatar del club
(o el del remitente si el club no tiene foto). Para que las fotos subidas (`/uploads/...`) se vean en
el push del sistema, definir `PUBLIC_API_URL` con la URL pública del backend.

Endpoints: `/api/social/users`, `/api/social/friends` (y `/request`, `/respond`, `/:friendId`),
`/api/clubs` (`/:id/join`, `/:id/leave`, `/:id`, `/:id/posts`, `/:id/posts/:postId`, `/:id/messages`, `/:id/messages/:messageId`) y
`/api/notifications` (`GET/PUT /settings`, `/:id/read`, `/read-all`).
Las tablas `friendships`, `clubs`, `club_members`, `club_posts`, `club_messages`, `notifications` y `notification_settings` se crean automáticamente al iniciar el backend.

### Cron de notificaciones en hosts que suspenden el servicio

El scheduler de episodios vive en el proceso (`node-cron`) y corre cada minuto, pero en
hosts que suspenden el servicio por inactividad (p. ej. Render free) **no corre mientras
duerme**. Para garantizarlo hay un endpoint interno que dispara una pasada:

- `POST /api/internal/run-scheduler` con header `x-internal-token: <INTERNAL_CRON_SECRET>`.
  Devuelve `503` si `INTERNAL_CRON_SECRET` no está configurada y `401` si el token no coincide.
  Es idempotente: la tabla `schedule_notifications` evita reenvíos. También ejecuta una
  pasada del enriquecimiento de metadatos pendientes (portadas/géneros/temporada).
- El workflow `.github/workflows/keep-alive.yml` lo llama cada 5 minutos (requiere los secrets
  `INTERNAL_CRON_SECRET` y, opcionalmente, `BACKEND_URL`). Además de disparar el scheduler,
  mantiene despierto al servicio.
- `GET /health` expone `push.configured` y `push.schedulerRunning` para diagnóstico rápido
  (y `email.configured` para los correos de suscripción).
- Los episodios también se registran como notificación in-app (`type: calendar`), visibles en la
  campanita aunque el push falle.

## Chat privado entre amigos

En **Amigos** cada amigo tiene un botón **Mensaje** que abre un chat 1‑a‑1; también hay una sección
**Mensajes** con las conversaciones y contador de no leídos. El chat solo funciona entre **amigos
aceptados**, se actualiza cada 5 s y marca los mensajes como leídos al abrirlos.

- Endpoints: `GET /api/social/messages/threads` y `GET/POST /api/social/messages/:friendId`
  (el `GET` acepta `before`/`limit` para paginar). Tabla `direct_messages`.
- Notificaciones: categoría **Mensajes privados** (activá/desactivá en Configuración → Notificaciones).

## Ver en conjunto (watch party)

Con un amigo podés iniciar una **sesión para ver un anime juntos**: en **Amigos** → **Ver juntos**
elegís un anime de tu lista; el amigo recibe la invitación. Dentro de la sala se sincronizan el
**episodio** y el **minuto** (se actualizan solos cada 4 s) y hay un **chat** en vivo. Las sesiones
activas aparecen en **Amigos → Sesiones activas**.

- Endpoints: `GET/POST /api/social/watch-parties`, `GET/PUT/DELETE /api/social/watch-parties/:id`
  y `GET/POST /api/social/watch-parties/:id/messages`. Tablas `watch_parties` y `watch_party_messages`.
- La v1 sincroniza **progreso + chat**, no reproduce video embebido.
- Notificaciones: categoría **Ver en conjunto**.

En **móvil**, la barra inferior tiene **Animes**, **Social**, **Calendario** y **Menú**: **Animes** abre directamente la lista por defecto en **Viendo**; **Social** abre una hoja con accesos a **Amigos** y **Clubes**; **Calendario** queda solo en la barra inferior. La barra superior desplazable muestra las categorías (**Viendo**, **Por Ver**, **Completados**, **Abandonados**), **Buscar** y **Estadísticas** (sin duplicar **Calendario**).

## Cuentas legacy

La UI actual inicia sesión con Firebase (email/contraseña o Google). Al registrarse
con email y contraseña se envía un correo de verificación y, hasta verificar el email,
la app muestra una pantalla con **Reenviar verificación** y **Ya verifiqué mi email**.

Un usuario legacy de la base vieja debe registrarse con el mismo email y verificar su
correo para que su cuenta se vincule automáticamente; también puede entrar con Google
usando ese email. Sin verificación, el backend responde `EMAIL_NOT_VERIFIED` al intentar
vincular una cuenta legacy. Los endpoints `/api/auth/register` y `/api/auth/login`
legacy siguen existiendo pero no se usan desde el frontend y quedan deshabilitados
si no hay `JWT_SECRET`.

## PWA / offline

El Service Worker cachea únicamente el shell de la app (HTML, JS/CSS e íconos).
Los datos del backend (animes, horarios) requieren conexión: si no hay red se
muestra un error de conexión y no se sirven datos desactualizados. Cuando hay una
nueva versión del SW se muestra un aviso en la parte superior con un botón
**Actualizar**; recién al pulsarlo se activa y recarga la nueva versión.

## Notificaciones

Al cerrar sesión se desuscribe el navegador y se elimina la suscripción push del
usuario, para que otro usuario del mismo dispositivo no reciba notificaciones de
la cuenta anterior. El scheduler notifica solo animes en estado `viendo` y usa
`SCHEDULER_TIMEZONE` (por defecto `America/Argentina/Buenos_Aires`).

Los horarios se pueden activar o desactivar individualmente con el ícono de campana.
Para cambiar el día, la hora o el anime de un horario existente hay que eliminarlo
y crearlo de nuevo.

## Música

El reproductor flotante usa una playlist fija de YouTube definida en
`frontend/src/components/MusicPlayer.jsx` (`PLAYLIST_ID`), con volumen, salto de
pista y control de reproducción; se recuerda la pista/posición mientras la pestaña
sigue abierta.

## Idiomas (i18n)

La app soporta **español (es)** e **inglés (en)**. El idioma se guarda **por
usuario** en `user_profiles.language` (migración automática al arrancar el
backend) y también en `localStorage` para cambios instantáneos.

- Cambialo en **Configuración → Idioma**. Se aplica a la interfaz, a los correos
  de Firebase (popups/login) y a las notificaciones generadas por el backend.
- El frontend envía `Accept-Language` en cada request; el backend prioriza
  `req.user.language` y usa el header como fallback (necesario en endpoints sin
  sesión, como el login).
- Diccionarios: `frontend/src/i18n/locales/{es,en}.json` y
  `backend/i18n/locales/{es,en}.json`. La API `t(language, key, params)` soporta
  interpolación `{var}` y fallback a español.
- Endpoint `PATCH /api/profile/language` con allowlist (`es`, `en`).
- Toda la interfaz (pantallas y modales) ya usa `useI18n().t()`, incluidos
  formateadores de fecha/número locales. En el backend están localizados el
  middleware de autenticación y las notificaciones; el resto de los mensajes de
  error puede migrarse a `t(resolveLanguage(req), 'errors.…')` de forma
  incremental reutilizando la misma infraestructura.

### Zona horaria

Todas las fechas/horas (mensajes, notificaciones) se guardan y leen como **UTC**
(Mysql2 `timezone: 'Z'` + `SET time_zone = '+00:00'` por conexión en
`backend/config/database.js`), y el frontend las muestra en la zona del
navegador. Sin esto, los horarios se desplazaban según la TZ del proceso Node.

## Seguridad

- No commitear `.env` ni `firebase-service-account.json`.
- El token de Firebase se renueva automáticamente con `onIdTokenChanged`.
- PIN de recuperación eliminado: la recuperación de contraseña usa Firebase.
- Si la base de datos no está disponible, la API responde 503 (no 401) para no
  cerrar la sesión del usuario.

## Scripts

Backend:

```bash
npm start       # producción
npm run dev     # nodemon
npm test        # tests unitarios con node --test (52 tests)
```

Frontend:

```bash
npm start
npm run build
npm test        # tests de utilidades y componentes (CRA/Jest, 8 tests)
npm run deploy  # gh-pages
```

Verificación de build (si el script npm falla por permisos de `node_modules/.bin`):

```bash
cd frontend && CI=false node node_modules/react-scripts/bin/react-scripts.js build
```
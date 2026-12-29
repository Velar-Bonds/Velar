# BACKEND.md : Estado y hoja de ruta del backend (apps/api)

> Documento vivo. Refleja el estado real del backend al revisar el código (no promesas).
> Dueño: agente de backend. El frontend NO edita esta carpeta : ver `docs/FRONTEND_GUIDE.md`.

## 0. Arquitectura (IMPORTANTE : leer primero)

**El bono ES un token real en Stellar (testnet).** No es un registro que "imita" un token.

- Cada bono = un **activo Stellar único** (cantidad 1, no divisible). Cada bono nuevo sale de su propia cuenta emisora, bloqueada (`masterWeight: 0`) en la misma tx de emisión; los bonos viejos siguen con la cuenta plataforma.
- **Tener el bono = tener ese activo** en la cuenta de custodia del dueño.
- **Transferir = mover el token**: dueño  a  cuenta de escrow (la "canasta")  a  nuevo dueño.
- **La canasta guarda el TOKEN**, no dinero. El pago es **físico/externo**; solo se registra el hash de su evidencia. (Trustless Work, si está activo, guarda 1 USDC de testnet como hito del pago.)
- La **propiedad y la historia viven en el ledger de Stellar** (verificable en stellar.expert).
- **Supabase = solo auth** (usuarios, roles, sesión) + índice de lectura para búsquedas rápidas.
  La fuente de verdad de la propiedad del bono es la blockchain, no Supabase.
- **Custodia asistida (demo):** el backend maneja las llaves (`.stellar-wallets.json`, gitignored)
  y firma las transacciones. El usuario no maneja wallets ni dinero.

Servicios clave: `StellarBondService` (emite/mueve/libera el token), `WalletService` (custodia/firma).
Para verlo funcionar: `docs/DEMO.md`  a  `npm run demo:flow`.

> **Trustless Work:** VELAR integra Trustless Work para crear un contrato Soroban de escrow por venta.
> Ese contrato guarda **1 USDC de testnet** que representa el pago, no el token del bono (el token
> lo retiene la canasta). Es opcional y best effort. Ver `TrustlessWorkService` y §3.

---

## 1. Qué YA está hecho y funciona

El backend está **sorprendentemente completo**. NestJS con prefijo global `/api`, CORS,
`ValidationPipe`, auth por JWT de Supabase y service role para operar la base.

Módulos implementados:

| Módulo | Estado | Notas |
|---|---|---|
| `auth` (AuthGuard) | ✅ | Valida Bearer token de Supabase, carga `profile` con rol. |
| `users` | ✅ | Directorio paginado/buscable, roles individuales o masivos, ciclo de cuenta y auditoría por usuario. |
| `parties` | ✅ | Listar/crear partidos. Seed de 5 partidos en la migración. |
| `bonds` | ✅ | register, findAll (filtrado por rol), findOne, freeze/unfreeze (TSE). |
| `transfers` | ✅ | Flujo completo: request a accept a registerPayment a validate a release a cancel. |
| `escrow` | 🟡 | Cliente HTTP a Trustless Work. Init/fund/approve/release/refund. Ver §3. |
| `audit` | ✅ | emit() + consultas. Tabla append-only con trigger que bloquea UPDATE/DELETE. Incluye `GET /audit/bonds/:tokenId/traceability` (todos los roles, sin restricción TSE). |
| `notifications` | ✅ | emit(userId, type, payload) + GET/PATCH. Notificaciones in-app por evento del ciclo de vida. |

Schema (`supabase/migrations/20260601000000_initial_schema.sql`): tablas `parties`,
`profiles`, `bonds`, `transfers`, `audit_events`; enums de estado; triggers de `updated_at`;
trigger de inmutabilidad de auditoría; trigger `handle_new_user`; índices; políticas RLS;
seed de partidos. **Sólido.**

Migración de notificaciones (`supabase/migrations/20260608000000_notifications.sql`): tabla `notifications` (`id`, `user_id` FK a `profiles` con `ON DELETE CASCADE`, `type`, `payload jsonb`, `read`, `created_at`), índices por usuario / fecha / no-leídas, y RLS que limita cada fila a su dueño (`user_id = auth.uid()`). El módulo `NotificationsModule` expone `emit()` y se inyecta en `TransfersService` y `BondsService`, que disparan notificaciones en: `offer_received`, `offer_accepted`, `offer_rejected`, `counter_offer_received`, `payment_confirmed`, `bond_approved`, `bond_rejected`.

### Endpoints actuales

```
GET    /api/users/me
PATCH  /api/users/me
GET    /api/users                 (admin/tse; incluye stellar_wallet_status + stellar_wallet_error)
PATCH  /api/users/:id/role        (admin)
POST   /api/users/bulk-role       (admin; `{ userIds, role }`, un evento por usuario)
GET    /api/users/:id/audit       (admin/tse)
POST   /api/users/:id/wallet/retry (admin; ver §14)
PATCH  /api/users/:id/deactivate   (admin; ver §12)
PATCH  /api/users/:id/reactivate   (admin; ver §12)

GET    /api/parties
GET    /api/parties/:id
POST   /api/parties

GET    /api/bonds
GET    /api/bonds/:tokenId
POST   /api/bonds                 (emisor/admin)
PATCH  /api/bonds/:tokenId/freeze     (tse/admin)
PATCH  /api/bonds/:tokenId/unfreeze   (tse/admin)

GET    /api/transfers
GET    /api/transfers/:id
POST   /api/transfers
PATCH  /api/transfers/:id/accept
PATCH  /api/transfers/:id/payment
PATCH  /api/transfers/:id/validate
PATCH  /api/transfers/:id/release
PATCH  /api/transfers/:id/cancel

GET    /api/audit/bonds/:tokenId/traceability   (trazabilidad completa, todos los roles auth)
GET    /api/audit/...             (timeline/eventos)

GET    /api/notifications                 (propias; { notifications, unreadCount })
PATCH  /api/notifications/read-all
PATCH  /api/notifications/:id/read

GET    /api/health/live           (liveness, público, sin dependencias)
GET    /api/health                (readiness, público; ver §7)
```

---

## 2. Bugs y deudas confirmados (orden de prioridad)

### 🔴 P0 : Bloquean que arranque o que funcione

1. **Crash al iniciar con Node 20** (`Node.js 20 detected without native WebSocket support`).
   El cliente de Supabase intenta abrir realtime. Arreglos posibles:
   - Subir a **Node 22+** (preferido), o
   - `npm i ws` y en `supabase.service.ts` hacer `globalThis.WebSocket ??= require('ws')`
     antes de `createClient`, o pasar opciones que desactiven realtime.

2. **21 archivos `.js` compilados dentro de `apps/api/src/`** (app.controller.js, etc.).
   Contaminan el repo y pueden cargarse en vez de los `.ts`. Hay que borrarlos y agregarlos
   a `.gitignore` (`apps/api/src/**/*.js`). Verificar que `tsconfig` emita a `dist/`.

3. **`SUPABASE_SERVICE_ROLE_KEY` no está en el repo** (correcto: es secreto). Quien clone debe
   pedirla al humano y ponerla en `apps/api/.env`. Sin ella el backend no opera la base.

4. **Confirmar que la migración fue aplicada** a la base de Supabase. Si no, aplicarla.

### 🟠 P1 : Seguridad y flujo

5. **Auto-asignación de rol en signup.** `handle_new_user()` lee `role` de
   `raw_user_meta_data`, así que un usuario puede registrarse como `admin/tse/validador`.
   **Fix:** forzar `comprador` por defecto e ignorar roles privilegiados enviados por el cliente;
   solo permitir `comprador`/`recomprador`/`emisor` (o solo `comprador`) en signup. Roles
   privilegiados se asignan vía `PATCH /api/users/:id/role` por un admin.

6. **Falta endpoint para listar destinatarios de transferencia.** Hoy `POST /api/transfers`
   exige el `toOwner` (UUID) a mano  a  fricción "comprador a recomprador". **Fix:** agregar
   `GET /api/users/recompradores` (o `GET /api/users/transferables`) que devuelva
   `{id, full_name, email, role}` de usuarios a los que se puede transferir, accesible a dueños.
   Esto desbloquea que el frontend use un `<select>` en vez de pedir UUIDs.

7. **Recursión potencial en RLS sobre `profiles`.** La policy `profiles_tse_admin` consulta
   `profiles` dentro de una policy ON `profiles`. Como el backend usa service_role (bypassa RLS)
   no se nota desde la API, pero **el frontend con acceso directo a Supabase puede romperse**
   con "infinite recursion detected". Reemplazar por función `SECURITY DEFINER` o claim de JWT.

### 🟡 P2 : Escrow real (ver §3) · datos demo · tests

8. **Escrow no es end-to-end** (detalle en §3).
9. **Sin datos demo** más allá de los partidos. Crear seed de usuarios (uno por rol),
   bonos y transferencias en distintos estados para que la demo cuente la historia.
10. **Tests y lint** sin revisar; probablemente quedan los specs por defecto de Nest.

---

## 3. Escrow / Trustless Work : estado actual

**El token del bono** lo mueve `StellarBondService` con custodia asistida:
- `acceptTransfer` / `acceptCounterOffer`  a  `lockInEscrow`: dueño  a  canasta. Si falla, la
  transferencia y el bono vuelven a `EN_VENTA` y la API responde 503.
- `releaseToken`  a  `releaseFromEscrow`: canasta  a  comprador, **antes** de tocar la base. Si falla,
  no cambia nada en la base. Es idempotente (si el comprador ya tiene el token, no repite).
- `cancelTransfer` / `approveReturn`  a  `returnFromEscrow`: canasta  a  vendedor.

**Trustless Work** (`TrustlessWorkService`) corre en paralelo, solo si están `TRUSTLESS_WORK_API_URL`,
`TRUSTLESS_WORK_API_KEY` y `TRUSTLESS_WORK_PLATFORM_ADDRESS`. Firma cada XDR con la llave custodial
y lo envía por `/helper/send-transaction`:
- Aceptar  a  `deployEscrow` (receiver = vendedor) + `fundEscrow` (el comprador deposita 1 USDC).
- Registrar pago  a  `markMilestoneCompleted`.
- Liberar  a  `approveMilestone` + `releaseFunds` (el USDC va al vendedor).
- Cancelar  a  `refundBuyer` (dispute + resolve, el USDC vuelve al comprador).

Si TW falla, se registra en el log y la venta sigue solo con la canasta.

**Pendiente:** que el usuario firme desde su wallet las ofertas, el escrow y la liberación (hoy solo
la compra directa y el pago negociado con wallet los firma el comprador), y cifrar las llaves de custodia.

---

## 4. Hoja de ruta sugerida (backend)

1. P0: arreglar arranque (Node 22 o polyfill `ws`), borrar `.js` de `src`, confirmar migración.
2. P1: endpoint de destinatarios + cerrar signup de roles + arreglar recursión RLS.
3. P2: seed de datos demo (script idempotente) + smoke test del flujo completo vía API.
4. Escrow real en testnet (requiere insumos del humano, §3).
5. Limpiar/añadir tests y lint; documentar la API (este archivo + ejemplos de request/response).

### Endpoints del módulo audit

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| GET | `/audit/bonds` | TSE/Admin | Buscar bonos con filtros |
| GET | `/audit/bonds/:tokenId/timeline` | TSE/Admin | Línea de tiempo completa del bono (bond + eventos + transfers con perfiles) |
| GET | `/audit/bonds/:tokenId/traceability` | Todos los roles | Trazabilidad consolidada: bond, events, transfers (sin perfiles embebidos), y `owners[]` derivado del servidor |
| GET | `/audit/events` | TSE/Admin | Eventos de auditoría recientes (paginados) |

#### GET /audit/bonds/:tokenId/traceability

Endpoint de trazabilidad consolidada. Reemplaza el patrón de dos fetch paralelos + derivación manual en el frontend.

**Auth:** Solo requiere `@UseGuards(AuthGuard)` — cualquier rol autenticado (tse, emisor, comprador, recomprador, validador, admin) puede acceder. **No tiene restricción TSE/admin**.

**Respuesta 200 OK:**
```json
{
  "bond": { /* BondToken camelCase */ },
  "events": [ /* AuditEvent[] camelCase */ ],
  "transfers": [ /* Transfer[] camelCase, SIN from_profile/to_profile */ ],
  "owners": [
    { "ownerId": "party-id", "name": "Partido Aurora", "since": "...", "until": "...", "paid": false, "current": false },
    { "ownerId": "user-id",  "name": "Juan Pérez",     "since": "...", "until": null,       "paid": true,  "current": true }
  ]
}
```

**Derivación de owners:**
1. Seed: `issuer_party_id` + `parties.name` desde el bono, con `since: bond.created_at`
2. Se iteran las transfers en orden cronológico ASC
3. Cada transfer cierra el owner anterior (`until`, `current=false`) y crea el nuevo
4. `paid: true` solo para transfers con status `liberada`
5. El último owner siempre tiene `current: true`

**404:** retorna el error estructurado descrito en la sección de contratos (`NOT_FOUND`).

**Seguridad:** Las transfers en la respuesta NO incluyen `from_profile` / `to_profile` (no hay fuga de datos de perfil).

## 5. Qué se necesita del humano

- [ ] `SUPABASE_SERVICE_ROLE_KEY` (Settings  a  API) para correr el backend.
- [ ] Confirmar Node 22+ disponible (o autorizar el polyfill `ws`).
- [ ] Para Trustless Work: `TRUSTLESS_WORK_PLATFORM_ADDRESS` con fondos de testnet y trustline USDC.
- [ ] Confirmar si la migración ya se aplicó a la base o si hay que aplicarla.

---

## 6. Contratos compartidos y validación runtime (issue #43)

`@velar/types` es la fuente de verdad para requests y responses JSON de `auth`, `bonds`,
`transfers`, `reports`, operaciones de `escrow`, `notifications` y `users`.

- `packages/types/src/schemas/`: schemas Zod por módulo.
- `packages/types/src/contracts.ts`: registro versionado `apiContracts`; asocia método, ruta,
  schemas de body/params/query y schema de respuesta.
- `packages/types/src/errors.ts`: códigos `ErrorCode`, catálogo español/inglés y forma estándar.
- Los DTOs de Nest conservan `class-validator` y Swagger; el contrato compartido agrega una
  segunda barrera sin remover reglas de negocio ni autorización.

El interceptor global `ContractValidationInterceptor` valida en el límite HTTP. Los requests se
validan siempre. Las respuestas se validan en desarrollo y tests; en producción se puede activar
con `CONTRACT_VALIDATE_RESPONSES=true`. Los downloads binarios se excluyen del registro JSON y el
upload multipart valida params y respuesta.

Forma de error estable:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Los datos enviados no son válidos.",
    "fields": { "email": ["Ingresá un correo electrónico válido."] }
  }
}
```

`ContractExceptionFilter` adapta también las excepciones existentes (`401`, `403`, `404`, reglas
de negocio y errores internos) a esta taxonomía. `Accept-Language: en` selecciona el catálogo en
inglés; español es el valor por defecto.

El signup público solo admite `usuario` y `partido`. `tse` y los demás roles privilegiados se
asignan por administración; nunca se autoasignan desde `/auth/register`.

### Comprobación local sin credenciales

```bash
npm run build --workspace @velar/types
npm run build --workspace apps/api
npm run lint --workspace apps/api
npm run test --workspace apps/api -- --runInBand
```

Las pruebas `common/contracts/*.spec.ts` validan payloads válidos/inválidos por cada módulo,
localización, drift de responses y que toda ruta JSON de los controladores cubiertos tenga contrato.

## 9. Procedencia y trazabilidad: reconstrucción de historia + integridad (issue #36)

Reconstruye la **historia verificada** de un bono a partir de la bitácora
append-only (`audit_events`), las `transfers` y los registros de escrow, y produce
un reporte de integridad con anomalías tipadas. La bitácora nunca se reordena ni
se muta (ver `docs/AGENTS.md` §4): el motor ordena una **copia**.

### Motor puro (`provenance/provenance-engine.ts`)
Funciones sin dependencias (ni Nest ni Supabase), fáciles de testear:
- `reconstructOwnership` — línea de tiempo de dueños (`OwnershipSegment[]`) a partir
  de los eventos de propiedad (`bond_emitido`, `bond_asignado`, `token_liberado`).
- `reconstructTransferLifecycle` — mapea los eventos de una transferencia a etapas
  ordenadas + índice de paso actual (`TRANSFER_LIFECYCLE_STEPS`) y si es terminal.
- `checkIntegrity` — anomalías tipadas: `out_of_order`, `ownership_gap`,
  `illegal_transition` (contra la máquina de estados `TRANSFER_TRANSITIONS`),
  `onchain_offchain_mismatch`, `missing_event`.
- `reconstructProvenance` — arma el `BondProvenance` + `IntegrityReport`.

### Servicio y endpoints (`provenance/`)
`ProvenanceService` es delgado: pide el `ProvenanceInput` a `AuditService`
(`getProvenanceInput` / `resolveTokenId`, que reutilizan los mappers de
trazabilidad) y corre el motor.
- `GET /bonds/:tokenId/provenance` — **autenticado** (cualquier rol): historia completa.
- `GET /public/bonds/:idOrToken/provenance` — **público** (verificación ciudadana);
  acepta `token_id` o el `bond_id` legible. La salida no expone mensajes privados
  de negociación (los lifecycles solo llevan estado + fechas).

### Tipos (`@velar/types`)
`BondProvenance`, `OwnershipSegment`, `TransferLifecycle`, `ProvenanceAnomaly` /
`ProvenanceAnomalyType`, `IntegrityReport`, `ProvenanceInput`, más el fixture
`provenanceFixture` para pruebas locales sin base de datos.

### Comprobación local sin credenciales
`npx jest` en `apps/api` (motor + servicio con `AuditService` mockeado). El motor
no toca la red ni la base; el servicio se prueba con dobles.

## 12. Ciclo de vida de la cuenta (issue #77)

`AuthService` solo tenía `login` y `register`: quien olvidaba la contraseña no podía
recuperarla, no había forma de cambiar el email, y no existía manera de desactivar una
cuenta comprometida. Esta capa cierra ese hueco **usando primitivos que Supabase Auth ya
provee**, sin agregar tablas ni columnas.

### Endpoints

```
POST  /api/auth/forgot-password   (público, 3/min)
POST  /api/auth/reset-password    (público, 5/min)
POST  /api/auth/change-email      (autenticado, 3/min)
PATCH /api/users/:id/deactivate   (admin)
PATCH /api/users/:id/reactivate   (admin)
```

Todos registrados en `apiContracts` (`@velar/types`) y cubiertos por
`controller-contract-coverage.spec.ts`.

### Decisiones que conviene conocer antes de tocar esto

**`forgot-password` responde siempre `{ ok: true }`.** Exista la cuenta o no, y aunque
Supabase falle. Si la respuesta, el código o el mensaje dependieran de si el email está
registrado, el endpoint se convertiría en un oráculo para enumerar cuentas. El error solo
se loguea. **No "arregles" esto devolviendo 404 cuando el usuario no existe.**

**El intento se audita igual, exista o no la cuenta.** Sirve para detectar abuso. Lo que
NO se registra es si el email existía, porque es justo el dato que no se filtra.

**Desactivar = banear en Supabase Auth** (`ban_duration: '876000h'`, ~100 años; `'none'`
para reactivar). Se usa el primitivo de Auth en vez de una columna `active` porque el
bloqueo ocurre en el emisor del token: con una bandera propia habría que acordarse de
chequearla en cada camino de autenticación, y el día que se olvide, la cuenta desactivada
vuelve a entrar. Por eso tampoco hace falta migración.

**`change-email` no aplica el cambio**: genera el enlace de confirmación de Supabase
(`generateLink`, tipo `email_change_new`), así que la dirección nueva solo queda activa
cuando su dueño confirma. Un token robado no alcanza para mudar la cuenta a otro correo.

**Un admin no puede desactivarse a sí mismo** — evita que el último admin se deje afuera.

### Eventos de auditoría

Todos vía `AuditService.emit()`, con los tipos nuevos en `@velar/types`:

| Evento | `actorId` | Payload |
|---|---|---|
| `auth_password_reset_requested` | `null` (anónimo) | `{ email }` |
| `auth_password_reset_completed` | dueño de la cuenta | — |
| `auth_email_change_requested` | dueño de la cuenta | `{ from, to }` |
| `auth_account_deactivated` | **el admin** | `{ targetUserId }` |
| `auth_account_reactivated` | **el admin** | `{ targetUserId }` |

### Rate limiting

`@nestjs/throttler` ya estaba en el proyecto y `login` ya llevaba `@Throttle` (10/min): se
extendió el mismo patrón en vez de introducir otro. `register` quedó en 5/min y
`forgot-password` en 3/min — más bajo porque es anónimo y provoca envío de correo, así que
sirve tanto para enumerar cuentas como para spamear una bandeja ajena.

### Configuración opcional

`AUTH_PASSWORD_RESET_REDIRECT_URL` — a dónde vuelve el usuario desde el enlace de
recuperación. Si no está, se usa el default de Supabase.

### Comprobación local sin credenciales
```bash
npm run test --workspace apps/api -- --testPathPatterns lifecycle
```
`SupabaseService` y `AuditService` mockeados en `auth/auth-lifecycle.service.spec.ts` y
`users/users-lifecycle.service.spec.ts`. Sin base de datos, sin `service_role`, sin correo
real.

---

## 13. Health checks: liveness/readiness con detalle por dependencia (issue #80)

`HealthModule` (`apps/api/src/health/`) expone dos endpoints públicos (`@Public()`, sin auth):

```
GET /api/health/live    liveness  : el proceso responde. Sin llamadas externas, siempre rápido.
GET /api/health         readiness : chequea TODAS las dependencias reales, en paralelo.
```

Se mantuvo `GET /health` como el endpoint de readiness (compatibilidad con quien ya lo consuma)
y se agregó `/health/live` como el endpoint liviano nuevo, en vez de mover ambos a `/health/ready`.

### `GET /health/live`

No hace ninguna llamada de red. Responde siempre rápido:

```json
{ "status": "ok", "uptime": 123, "version": "0.0.1", "commit": "unknown", "deployedAt": "2026-08-28T19:00:00.000Z" }
```

### `GET /health` (readiness)

Chequea, todas en paralelo con `Promise.all` (una dependencia lenta no bloquea a las demás) y
con el mismo timeout de 3s por dependencia que ya existía:

- **Supabase** (`up`/`down`) : sin cambios, igual que antes.
- **Stellar Horizon** (`up`/`down`, campo `stellar`) : sin cambios, igual que antes.
- **Soroban RPC** (`up`/`down`, campo `soroban`, **nuevo**) : llama `getHealth` sobre
  `SOROBAN_RPC_URL` (`apps/api/src/escrow/stellar.config.ts`). Antes un Horizon sano podía
  esconder un RPC de contratos caído; ahora se reporta aparte.
- **Wallets de plataforma y escrow** (campo `wallets.platform` / `wallets.escrow`, **nuevo**) :
  lee el balance nativo (XLM) de cada cuenta vía Horizon.
  - `ok` : balance ≥ `ESCROW_MIN_XLM_BALANCE` (default 5 XLM).
  - `degraded` : balance por debajo del umbral — riesgo real de incidente (no puede pagar fees /
    reservas), pero el servicio sigue funcionando, así que NO tira 503.
  - `down` : la cuenta configurada es inalcanzable (Horizon no responde o la cuenta no existe).
  - `unconfigured` : no hay `WalletService.platformAddress`/`escrowAddress` (dev/test sin
    credenciales VELAR). No es un incidente, así que no afecta el status agregado.

Respuesta cuando todo está sano:

```json
{
  "status": "ok",
  "supabase": "up",
  "stellar": "up",
  "soroban": "up",
  "wallets": {
    "platform": { "status": "ok", "label": "platform", "address": "G...", "balanceXlm": 42.5, "minBalanceXlm": 5 },
    "escrow":   { "status": "ok", "label": "escrow",   "address": "G...", "balanceXlm": 30.1, "minBalanceXlm": 5 }
  },
  "uptime": 4213,
  "version": "0.0.1",
  "commit": "unknown",
  "deployedAt": "2026-08-28T19:00:00.000Z"
}
```

**Status agregado y código HTTP:**

- `status: "ok"` → HTTP 200.
- `status: "degraded"` → HTTP 200 (algo pide atención — ej. wallet con balance bajo — pero
  ninguna dependencia crítica está caída).
- `status: "down"` → HTTP 503 (`HttpException`, igual que antes). Se dispara si Supabase, Horizon,
  Soroban RPC, o una wallet **configurada** están caídos. `unconfigured` nunca dispara `down`.

**Build/version info:** `version` sale de `npm_package_version` (lo inyecta `npm` en runtime);
`commit` de `GIT_COMMIT_SHA` / `VERCEL_GIT_COMMIT_SHA` / `RENDER_GIT_COMMIT` (el que exista según
la plataforma de deploy) o `"unknown"` en local; `deployedAt` de `DEPLOYED_AT` si el deploy la
define, si no cae al momento en que arrancó el proceso.

**Variables de entorno nuevas (opcionales, con default sensato):**

```bash
ESCROW_MIN_XLM_BALANCE=5   # umbral de balance nativo bajo el cual una wallet se reporta 'degraded'
GIT_COMMIT_SHA=            # opcional, para el payload de debugging
DEPLOYED_AT=               # opcional, ISO timestamp del deploy
```

### Comprobación local sin credenciales

`HealthService.spec.ts` mockea `SupabaseService` y `WalletService`, y usa `jest.spyOn(globalThis, 'fetch')`
para simular Horizon/Soroban — no se necesita conexión real a testnet ni credenciales VELAR:

```bash
npm run build --workspace apps/api
npm run lint --workspace apps/api
npm run test --workspace apps/api -- health
```

---

## 14. Reconciliación de wallets de custodia (`failed` → retry)

`AuthService.register` y `UsersService.ensureProfileWallet` llaman a `WalletService.createWalletRecord()`. Friendbot (testnet) puede fallar; **el registro no se aborta**: se persiste `stellar_wallet_status = 'failed'` y el mensaje en `stellar_wallet_error`. Un perfil o partido en `failed` no puede recibir tokens de bono hasta que haya una cuenta funded.

Esto **no** cambia el interior de Friendbot ni de `createWalletRecord()`. La capa de resiliencia es `WalletReconciliationService`: vuelve a llamar al mismo método.

### Por qué quedan wallets `failed` (y por qué GET no las sana)

- **Register:** si `createWalletRecord()` tira o devuelve `status: 'failed'`, el profile (y el party, si aplica) se guarda igual, con status/error. El alta de cuenta no depende de Friendbot.
- **`ensureProfileWallet`:** corre solo desde `getProfile` cuando `stellar_wallet` está vacío. Si Friendbot falla, `createWalletRecord()` **igual persiste un keypair** y el profile queda con `stellar_wallet` seteado y status `failed`.
- **`getProfile` no reintenta** si `stellar_wallet` ya tiene valor. Un failed con clave pública **nunca** se auto-repara en `GET /api/users/me`. La reconciliación tiene que filtrar por **status**, no por “falta de clave”.

### Cómo selecciona el job

Consulta `profiles` y `parties` con `stellar_wallet_status = 'failed'`, índices parciales en `20260829000000_custodial_wallet_retry.sql`.

Además exige `stellar_wallet_retry_count < 5` y que el backoff sobre `stellar_wallet_last_retry_at` ya haya vencido (si nunca se reintentó, entra). El lote está acotado (~10 filas) para caber en una invocación serverless de 60s y no martillar Friendbot.

### Reintentos acotados

Columnas (profiles y parties): `stellar_wallet_retry_count` (default 0), `stellar_wallet_last_retry_at`, más las existentes `stellar_wallet_status` / `stellar_wallet_error`.

| Resultado | Persistencia |
|---|---|
| Éxito (`created` / `funded`) | Actualiza clave, status, limpia `stellar_wallet_error`, resetea `retry_count`. |
| Falla | Incrementa `retry_count`, escribe `stellar_wallet_error`, setea `last_retry_at`. |

Tope **5** intentos. Backoff exponencial a partir de `last_retry_at` (p. ej. 1m, 5m, 15m, 1h, 6h). Al llegar al máximo, el job **omite** la fila.

Cada reintento llama `createWalletRecord(label)` otra vez. Ese método hace `Keypair.random()`: **es un keypair nuevo**, no un “fund” de la clave failed. Queda aceptado en este epic; no se agregó un fund-existing-key.

### Por qué no hay `@nestjs/schedule`

La API corre en **Vercel serverless** (`vercel.api.json`, `api/index.ts`, `maxDuration` 60s). Un cron de `@nestjs/schedule` no corre entre invocaciones en frío: no está en el stack y **no** hay que agregarlo.

El lote `WalletReconciliationService.reconcileFailedWallets()` no está en un cron Nest. Hoy se dispara el reintento **por usuario** con `POST /api/users/:id/wallet/retry` (admin). El método de lote queda listo para un Vercel Cron / HTTP futuro; no es un proceso Nest de larga duración.

### `POST /api/users/:id/wallet/retry` (solo admin)

Reintento **manual de un usuario**. Misma barra que `setRole` / `deactivate`: `actorRole !== 'admin'` → `ForbiddenException`. **TSE no reintenta.** No es self-retry; no toca `PATCH /api/users/me/wallet` (Freighter).

Si la operación no tira, `AuditService.emit()` con tipo `wallet_retry_requested` (`AuditEventType`; valor en `audit_event_type` vía `20260829000001_wallet_retry_audit_event.sql`). `actorId` = admin. Payload típico: `targetUserId`, status previo/nuevo, `publicKey` / `error` si aplica.

### Superficie en `GET /api/users`

`listUsers` (admin/tse) ya hace `select('*, parties(*)')`. Con las columnas de wallet en el schema, el directorio **ya trae** `stellar_wallet_status`, `stellar_wallet_error`, `retry_count` y `last_retry_at` — no hace falta un endpoint extra de “salud de wallet”.

### Comprobación local sin credenciales

Specs con `WalletService.createWalletRecord` y `SupabaseService` mockeados (mismo patrón que `users-lifecycle.service.spec.ts`). **Sin** Friendbot real, testnet ni credenciales VELAR.

```bash
npm run test --workspace apps/api -- --testPathPatterns wallet-reconciliation
```

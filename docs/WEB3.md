# Web3 en VELAR : Conceptos, herramientas y cómo se aplican

> Guía técnica concisa de todos los conceptos de blockchain y Web3 usados en la plataforma.

---

## Índice

1. [¿Qué es Web3 y por qué VELAR lo usa?](#1-qué-es-web3-y-por-qué-velar-lo-usa)
2. [Stellar : la blockchain elegida](#2-stellar--la-blockchain-elegida)
3. [Tokens / Activos nativos de Stellar](#3-tokens--activos-nativos-de-stellar)
4. [Wallets y custodia asistida](#4-wallets-y-custodia-asistida)
5. [Trustlines](#5-trustlines)
6. [Escrow on-chain](#6-escrow-on-chain)
7. [Soroban : contratos inteligentes](#7-soroban--contratos-inteligentes)
8. [Auditoría inmutable](#8-auditoría-inmutable)
9. [Stellar SDK (JavaScript/TypeScript)](#9-stellar-sdk-javascripttypescript)
10. [Trustless Work : escrow como servicio](#10-trustless-work--escrow-como-servicio)
11. [Flujo completo on-chain paso a paso](#11-flujo-completo-on-chain-paso-a-paso)
12. [Glosario rápido](#12-glosario-rápido)

---

## 1. ¿Qué es Web3 y por qué VELAR lo usa?

**Web3** es el paradigma donde los datos críticos de una aplicación no viven solo en una base de datos centralizada, sino en una **blockchain pública y verificable** por cualquier persona.

En VELAR el problema central es la **confianza**: ¿quién es realmente el dueño de un bono político? ¿Cambió de manos correctamente? ¿El TSE puede verificarlo sin depender de que nadie altere un registro en Postgres?

La respuesta es registrar la propiedad del bono **directamente en la blockchain de Stellar**. Una vez que el token está ahí, ningún servidor, base de datos ni administrador puede alterar ese historial. Es la fuente de verdad.

---

## 2. Stellar : la blockchain elegida

**Stellar** es una blockchain de capa 1 diseñada para movimiento de activos digitales con:

- **Finality en ~5 segundos** : las transacciones son definitivas, sin reorganizaciones.
- **Fees mínimos** : fracciones de centavo por operación (no hay gas fees impredecibles).
- **Activos nativos** : cualquier cuenta puede emitir y transferir activos sin necesidad de contratos (a diferencia de Ethereum, donde ERC-20 requiere Solidity).
- **Soroban** : entorno de contratos inteligentes basado en WebAssembly (Rust), añadido en 2024.

VELAR usa Stellar Testnet para desarrollo y Stellar Mainnet como destino de producción.

**Explorador público:** [`stellar.expert/explorer/testnet`](https://stellar.expert/explorer/testnet)

### ¿Por qué Stellar y no Ethereum?

| Criterio | Stellar | Ethereum |
|---|---|---|
| Velocidad de confirmación | ~5 s | 12-15 s (pos) |
| Costo por transacción | < $0.001 | $0.10 – $50+ |
| Activos nativos (sin contrato) | ✅ | ❌ (requiere ERC-20) |
| Orientado a pagos institucionales | ✅ | Parcial |
| Soporte de contratos inteligentes | ✅ (Soroban) | ✅ (Solidity) |

---

## 3. Tokens / Activos nativos de Stellar

En Stellar, cualquier cuenta puede **emitir un activo** simplemente especificando un código y la cuenta emisora. No se necesita un contrato.

### Cómo funciona el bono como token

```
Activo: BOND-abc123   (código único por bono)
Emisor: cuenta propia del bono, creada al emitirlo y bloqueada
Cantidad total: 1     (no divisible  a  único, como un NFT)
```

- **Emitir** = cuando el TSE aprueba el bono, el backend arma **una sola transacción** que crea la cuenta emisora del bono, abre la trustline del dueño, le paga 1 unidad y bloquea la emisora (`setOptions({ masterWeight: 0 })`). La firman la plataforma, el dueño y la emisora nueva; la llave de la emisora no se guarda.
- **Transferir** = operación `Payment` en Stellar: mueve el token de una cuenta a otra.
- **"Ser dueño" = tener el token** en tu cuenta de Stellar. No hay base de datos que diga quién es el dueño; la blockchain lo determina.

### ¿Por qué cantidad 1 y no divisible?

Un bono físico es único : no existe medio bono. En Stellar se logra creando el activo con `asset_type: credit_alphanum12`, emitiendo exactamente `1` unidad y bloqueando la cuenta emisora para que nadie pueda volver a emitir más. Esto lo hace funcionalmente idéntico a un NFT.

> Los bonos emitidos antes de este cambio salieron de la cuenta emisora compartida de la plataforma (la wallet `platform`), que no está bloqueada. El backend los sigue reconociendo: si un bono no tiene `stellar_issuer_public_key`, usa esa cuenta.

---

## 4. Wallets y custodia asistida

Una **wallet** en Stellar es simplemente un par de llaves criptográficas:

- **Clave pública** (`G...`) : es la "dirección", visible para todos.
- **Clave privada** (`S...`) : firma transacciones; quien la tiene controla la cuenta.

### Problema: usuarios no técnicos

El TSE, los partidos y los compradores no deben aprender a manejar llaves privadas, instalar Freighter ni guardar seedphrases. Cualquier fricción aquí destruye la adopción institucional.

### Solución: wallets de custodia (Custodial Wallets)

VELAR crea y administra las wallets **en nombre de cada actor**:

```
Backend (NestJS)
  ├── wallet_platform      a  opera el sistema, paga fees
  ├── wallet_tse           a  firma emisiones de bonos
  ├── wallet_partido_X     a  recibe/vende bonos del partido X
  ├── wallet_usuario_Y     a  compra/vende bonos del usuario Y
  └── wallet_escrow_Z      a  custodia temporal durante traspasos
```

Las llaves privadas viven **sin cifrar** en el servidor: en `STELLAR_WALLETS_JSON` (Vercel), en `.stellar-wallets.json` (local, gitignored) o en la tabla `custody_wallets` de Supabase. Antes de mainnet hay que cifrarlas (AES-256-GCM con la llave maestra en un KMS) o moverlas a un **HSM**.

**Ventaja:** el usuario interactúa con una UI normal (login, botones). No ve llaves, no paga fees directamente.
**Compromiso:** el backend tiene custodia; si el servidor se compromete, las wallets se comprometen. Mitigable con HSM + multisig.

### Self-custody opcional (Freighter) — camino no custodial

Como evolución, VELAR permite que un usuario use **su propia wallet** ([Freighter](https://www.freighter.app/)) sin entregar llaves al backend. Es un camino **opcional y detrás de un flag**; el flujo custodial sigue siendo el default de la demo.

**Conexión y vinculación (frontend):**
- `apps/web/lib/wallet.tsx` expone un `WalletProvider` (React context) sobre **Stellar Wallets Kit** (Freighter, ahora Varial, y otras), con `connect()/disconnect()`, el `publicKey` conectado (persistido en `localStorage`) y verificación de que la wallet esté en TESTNET.
- El usuario puede vincular esa wallet a su perfil con `PATCH /api/users/me/wallet` (columna `profiles.stellar_public_key`, migración `20260629120000_self_custody_wallet`). Esto no reemplaza `stellar_wallet` (la wallet de custodia asistida).

**Firma de una transferencia (no custodial):**

```
1. Front  →  POST /api/transfers/:id/build-xdr
      Backend arma la tx de pago del token (source = wallet propia del vendedor,
      destination = wallet del comprador) y devuelve el XDR SIN FIRMAR.

2. Front  →  StellarWalletsKit.signTransaction(xdr, { networkPassphrase: TESTNET })
      El vendedor firma en el navegador. El backend nunca ve la llave privada.

3. Front  →  POST /api/transfers/:id/submit-xdr  { signedXdr }
      Backend somete el XDR firmado a Horizon y devuelve el tx_hash.
```

Se activa con `NEXT_PUBLIC_SELF_CUSTODY=1`. Con el flag apagado, las negociaciones usan el camino custodial (`acceptTransfer`/`releaseToken`) sin cambios. El botón "Firmar con mi wallet" aparece solo para el vendedor (dueño actual) cuando el flag está activo.

### Métodos de pago elegidos por el dueño + liquidación wallet (DvP atómico)

Al publicar un bono, el **dueño elige qué métodos de pago acepta** (columna `bonds.payment_methods`, migración `20260629140000_bond_payment_methods`):

- `sinpe` / `transferencia` → pago **P2P off-chain**: negociación → escrow → evidencia → release.
- `wallet` → **USDC on-chain** tras aceptación: el comprador elige `paymentMethod: wallet` al ofertar; cuando el vendedor acepta, la negociación queda en `aceptada` y el comprador paga en **Negociaciones** con Freighter (DvP atómico).

La wallet de cobro del partido/vendedor se resuelve en este orden: `profiles.stellar_public_key` (Freighter vinculada) → `profiles.stellar_wallet` → `parties.stellar_wallet`.

Flujo negociado + wallet (`transfers.payment_method`, migración `20260630120000_transfer_payment_method`):

```
1. Comprador oferta en marketplace con paymentMethod: wallet
2. Vendedor acepta → transfer queda ACEPTADA (sin escrow TW off-chain)
3. Comprador  →  POST /api/transfers/:id/build-wallet-payment-xdr
      Backend arma tx atómica USDC↔bono (monto de la negociación)
4. Freighter firma  →  POST /api/transfers/:id/submit-wallet-payment-xdr
      USDC va a la wallet del partido; bono al comprador; transfer LIBERADA
```

También existe **compra instantánea** (`instant-buy/*`) como atajo sin negociación; el flujo principal recomendado es negociar primero.

Atomicidad: el vendedor no necesita estar online (el backend firma su operación con la llave custodial del vendedor) y nadie puede quedarse con el pago sin entregar el bono, ni viceversa. La tasa CRC→USDC es configurable con `STELLAR_USDC_CRC_RATE` (default 530).

**Mainnet:** la API cambia de red con `STELLAR_NETWORK=mainnet` (`apps/api/src/escrow/stellar.config.ts`). **El front todavía no:** `apps/web/lib/stellar.ts` y `apps/web/lib/wallet.tsx` tienen testnet fijo, y `NEXT_PUBLIC_STELLAR_NETWORK` no lo lee ningún código. Además requiere USDC real y wallets fondeadas (sin Friendbot).

---

## 5. Trustlines

En Stellar, una cuenta no puede recibir un activo hasta que **establece una trustline**: una declaración explícita de que confía en ese activo.

```
wallet_partido.changeTrust({ asset: BOND-abc123, limit: "1" })
```

VELAR gestiona las trustlines automáticamente antes de cada transferencia:

1. Antes de emitir un bono  a  el backend verifica / crea la trustline del partido.
2. Antes de liberar el escrow  a  verifica la trustline del comprador.

Esto evita transacciones fallidas por trustline faltante : uno de los errores más comunes al trabajar con activos Stellar.

---

## 6. Escrow on-chain

**Escrow** es un mecanismo donde un tercero custodia un activo hasta que se cumple una condición. En VELAR, la condición es la confirmación del pago físico.

### Escrow clásico en Stellar (cuenta intermedia)

```
1. Vendedor acepta  a  token va a cuenta_escrow (la "canasta" de VELAR)
2. Comprador registra pago (hash del comprobante)
3. Vendedor confirma  a  el backend firma el release  a  token va al comprador
```

La canasta es **una cuenta Stellar normal cuya llave guarda el backend** (no es multisig). Ni el vendedor ni el comprador pueden mover el token mientras está ahí, pero el backend sí: es parte de la custodia asistida. Si la venta se cancela, el backend devuelve el token al vendedor.

### Escrow vía Trustless Work

Además de la canasta, VELAR integra **Trustless Work**, una API que despliega contratos Soroban de escrow sobre Stellar. **El contrato de TW no guarda el token del bono:** guarda 1 USDC de testnet que representa el pago (TW en dev solo acepta USDC). Ver §10.

---

## 7. Soroban : contratos inteligentes

**Soroban** es el entorno de contratos inteligentes de Stellar, introducido en 2024. Los contratos se escriben en **Rust**, se compilan a **WebAssembly (WASM)** y se ejecutan en la propia blockchain.

### Contrato `VelarBond` (en `contracts/velar-bond/`)

VELAR tiene su propio contrato Soroban que representa un bono individual con **toda su metadata on-chain**:

```rust
pub struct BondDetails {
    pub bond_id:            String,
    pub party_id:           String,
    pub certificate_number: String,
    pub series:             String,
    pub face_value:         i128,       // valor en colones
    pub currency:           Symbol,
    pub interest_rate_bps:  u32,        // basis points (650 = 6.50%)
    pub issue_date:         u64,
    pub maturity_date:      u64,
    pub document_hash:      BytesN<32>, // SHA-256 del PDF del certificado
    pub current_owner:      Address,
    pub status:             Status,     // Active / InEscrow / Frozen / Sold / Cancelled
    pub created_at:         u64,
}
```

**Funciones del contrato:**
- `__constructor(tse, args)` : inicializa el bono en el mismo deploy (firma el TSE)
- `transfer(to)` : transfiere propiedad (firma el dueño)
- `freeze()` / `unfreeze()` : congela o descongela (solo TSE)
- `set_in_escrow()` / `set_active()` : marca la venta en curso (dueño); un bono congelado no sale de `Frozen` por esta vía. El flujo de venta del backend todavía no llama estas funciones ni `transfer`
- `set_document_hash(hash)` : escribe el hash del certificado (solo TSE)
- `details()`, `current_owner()`, `status()`, `tse()` : lecturas

### Cómo funciona el deploy por bono

Cada bono tiene su **propio contrato desplegado** (una instancia nueva por bono). Esto significa que la metadata de cada bono está en la blockchain, con su `contractId` único.

```typescript
// SorobanBondService.deployBond(): deploy + constructor en una sola tx
const { contractId, initTxHash } = await sorobanService.deployBond({
  partyOwner: "GABC...",
  partyId:    "uuid-partido",
  bondId:     "uuid-bono",
  // ...
});
// contractId se guarda en bonds.soroban_contract_id
```

### Modo dual (compatibilidad)

El sistema tiene **dos modos**:
- **Con Soroban** (`SOROBAN_VELAR_BOND_WASM_HASH` definido): despliega un contrato por bono + activo Classic.
- **Sin Soroban** (por defecto en dev): solo Classic Assets de Stellar (más simple, compatible con el stack existente).

---

## 8. Auditoría inmutable

Toda acción relevante genera un **evento de auditoría** que se guarda en la tabla `audit_events` de Postgres con política `append-only` (no se puede actualizar ni borrar mediante RLS de Supabase):

```sql
CREATE TABLE audit_events (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bond_token_id uuid REFERENCES bonds(token_id),
  transfer_id   uuid REFERENCES transfers(id),
  type          audit_event_type NOT NULL,
  actor_id      uuid REFERENCES profiles(id),
  payload       jsonb NOT NULL DEFAULT '{}',
  tx_hash       text,
  created_at    timestamptz NOT NULL DEFAULT now()
);
```

### Tipos de evento (`audit_event_type`)

| Evento | Disparado por | Descripción |
|--------|--------------|-------------|
| `bond_emitido` | `BondsService.register()` / `approveRequest()` | TSE emite un bono on-chain |
| `bond_asignado` | `BondsService.register()` / `approveRequest()` | Bono asignado al dueño inicial |
| `bond_published` | `BondsService.publish()` | Dueño publica el bono en el marketplace |
| `bond_congelado` | `BondsService.freeze()` | TSE congela un bono |
| `bond_descongelado` | `BondsService.unfreeze()` | TSE descongela un bono |
| `bond_cancelado` | *(futuro)* | Bono cancelado |
| `transfer_solicitada` | `TransfersService.requestTransfer()` | Comprador solicita comprar un bono |
| `transfer_aceptada` | `TransfersService.acceptTransfer()` | Vendedor acepta la solicitud |
| `counter_offer_sent` | `TransfersService.counterOffer()` | Vendedor envía contraoferta |
| `transfer_rechazada` | `TransfersService.rejectTransfer()` | Vendedor rechaza la oferta |
| `transfer_cancelada` | `TransfersService.cancelTransfer()` / `requestReturn()` / `approveReturn()` | Transferencia cancelada |
| `escrow_bloqueado` | `TransfersService.acceptTransfer()` / `acceptCounterOffer()` | Bono bloqueado en escrow on-chain |
| `pago_registrado` | `TransfersService.registerPayment()` | Comprador registra evidencia de pago |
| `pago_validado` | `TransfersService.validatePayment()` | Validador confirma el pago |
| `token_liberado` | `TransfersService.releaseToken()` | Bono liberado al nuevo dueño |
| `documento_subido` | `BondsService.uploadDocument()` | TSE sube el certificado PDF del bono |
| `party_created` | `PartiesService.create()` | Nuevo partido registrado en el sistema |
| `wallet_provisioned` | `WalletService.createWalletRecord()` | Wallet Stellar creada para un actor |

Cada transacción on-chain tiene además su **hash de Stellar**: un identificador criptográfico único que permite verificar la operación en el explorador público, independientemente de VELAR.

**Doble capa de auditoría:**
1. `audit_events` en Postgres → rápido de consultar, accesible para el TSE desde la UI.
2. Transacciones en Stellar → inmutable, verificable públicamente sin depender de VELAR.

---

## 9. Stellar SDK (JavaScript/TypeScript)

VELAR usa [`@stellar/stellar-sdk`](https://stellar.github.io/js-stellar-sdk/) v15 para todas las operaciones on-chain.

### Operaciones más usadas

```typescript
import {
  Keypair,
  Asset,
  TransactionBuilder,
  Operation,
  Networks,
  rpc,         // para Soroban
  Contract,    // para contratos Soroban
  nativeToScVal,
  scValToNative,
} from '@stellar/stellar-sdk';

// Crear un activo
const asset = new Asset('BOND-abc123', issuerPublicKey);

// Operación de pago (transferir el token)
Operation.payment({ destination, asset, amount: '1' });

// Operación changeTrust (trustline)
Operation.changeTrust({ asset, limit: '1' });

// Bloquear la cuenta emisora del bono tras emitir 1 unidad
Operation.setOptions({ source: issuerPublicKey, masterWeight: 0 });

// Construir y firmar transacción
const tx = new TransactionBuilder(sourceAccount, { fee, networkPassphrase })
  .addOperation(op)
  .setTimeout(30)
  .build();
tx.sign(keypair);
```

---

## 10. Trustless Work : escrow como servicio

[**Trustless Work**](https://trustless.work) es una API construida sobre Stellar/Soroban que abstrae la lógica de escrow:

- Despliega contratos Soroban de escrow bajo demanda (vía API REST) y devuelve XDR sin firmar.
- En VELAR la plataforma es approver, release signer y dispute resolver, así que hoy **VELAR sigue siendo el árbitro**.

### Cómo lo usa VELAR (`apps/api/src/escrow/trustless-work.service.ts`)

Es opcional (`TRUSTLESS_WORK_API_URL`, `TRUSTLESS_WORK_API_KEY`, `TRUSTLESS_WORK_PLATFORM_ADDRESS`) y *best effort*: si falla, la venta sigue solo con la canasta.

```
Vendedor acepta   →  deployEscrow (receiver = vendedor) + fundEscrow (comprador deposita 1 USDC)
Pago registrado   →  markMilestoneCompleted
Vendedor confirma →  approveMilestone + releaseFunds (el USDC va al vendedor)
Cancelación       →  refundBuyer: dispute + resolve, el USDC vuelve al comprador
```

El token del bono **no** pasa por TW: lo mueve la canasta. El id del contrato TW se guarda en `transfers.escrow_contract_id`.

---

## 11. Flujo completo on-chain paso a paso

```
┌─────────────────────────────────────────────────────────────────────┐
│                        STELLAR TESTNET                              │
│                                                                     │
│  [TSE emite bono]                                                   │
│    una tx: crea ISSUER_bono, PARTIDO ──changeTrust──► BOND-abc123   │
│            ISSUER_bono ──payment(1)──► PARTIDO, ISSUER bloqueado    │
│                                                                     │
│  [Partido pone en venta  a  Usuario solicita compra]                  │
│    (solo en DB : no hay tx on-chain todavía)                        │
│                                                                     │
│  [Partido acepta  a  bono entra a escrow]                             │
│    PARTIDO_wallet ──payment(1)───► ESCROW_wallet 🔒                 │
│    (la llave de la canasta la tiene el backend)                     │
│                                                                     │
│  [Usuario registra pago]                                            │
│    (se guarda hash del comprobante en DB)                           │
│                                                                     │
│  [Partido confirma  a  bono sale a usuario]                           │
│    ESCROW_wallet ──payment(1)───► USUARIO_wallet 🎉                 │
│                                                                     │
│  Cada ── es una transacción real, con tx_hash verificable           │
└─────────────────────────────────────────────────────────────────────┘
```

**Con Soroban activo**, cada bono tiene además su contrato `VelarBond` con la metadata y el hash del certificado. El flujo de venta todavía no llama `set_in_escrow` ni `transfer` del contrato, así que su `current_owner` queda en el dueño inicial: la propiedad real la da el token Classic, que pasa por `ESCROW_wallet`. Si Trustless Work está configurado, su contrato lleva en paralelo el hito del pago en USDC de testnet.

---

## 12. Glosario rápido

| Término | Significado en VELAR |
|---|---|
| **Blockchain** | Registro distribuido e inmutable de transacciones |
| **Stellar** | La blockchain que usa VELAR para mover los bonos |
| **Testnet** | Red de pruebas de Stellar (sin valor real) |
| **Asset / Token** | El bono representado como activo nativo de Stellar |
| **Wallet** | Par de llaves criptográficas que controla una cuenta Stellar |
| **Custodia asistida** | El backend crea y administra las wallets por el usuario |
| **Trustline** | Permiso explícito para recibir un activo en Stellar |
| **Escrow** | Cuenta/contrato que bloquea el token hasta que se confirma el pago |
| **Multisig** | Cuenta que requiere múltiples firmas para operar |
| **Soroban** | Entorno de contratos inteligentes de Stellar (Rust  a  WASM) |
| **Contract ID** | Dirección única de un contrato desplegado en Soroban |
| **tx_hash** | Identificador criptográfico de una transacción (verificable públicamente) |
| **WASM** | WebAssembly : formato de bytecode que ejecutan los contratos Soroban |
| **RLS** | Row Level Security de Postgres (usado en Supabase para `audit_events`) |
| **Trustless Work** | API de escrow sobre Soroban, usada como servicio externo |
| **NFT institucional** | Activo único no divisible (cantidad 1) : equivalente funcional de un NFT |
| **Classic Asset** | Activo Stellar sin contrato (el modo por defecto de VELAR) |
| **Keypair** | Par clave pública + privada que identifica y autoriza una cuenta |
| **Finality** | Confirmación irreversible de una transacción (~5s en Stellar) |

---

> Para ver el token moverse en tiempo real, levanta el proyecto y abre [`stellar.expert/explorer/testnet`](https://stellar.expert/explorer/testnet) mientras ejecutas `npm run demo:flow`.

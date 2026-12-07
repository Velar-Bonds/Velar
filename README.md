![VELAR](docs/banner.png)

# VELAR

TALLER GRANTFOX

**Infraestructura blockchain para el traspaso digital de propiedad de bonos de partidos políticos.**

> Trazabilidad, custodia y auditoría en tiempo real sobre Stellar — para el TSE, partidos y ciudadanos.

<div align="center">

[![Demo en vivo](https://img.shields.io/badge/▶_Demo_en_vivo-velar--web.vercel.app-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://velar-web.vercel.app/)
[![Desplegado en Vercel](https://img.shields.io/badge/Desplegado_en-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://velar-web.vercel.app/)
[![CI](https://github.com/Velar-Bonds/Velar/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Velar-Bonds/Velar/actions/workflows/ci.yml)

</div>

---

<div align="center">

![Next.js](https://img.shields.io/badge/Next.js_16-000000?style=flat&logo=next.js&logoColor=white)
![NestJS](https://img.shields.io/badge/NestJS-E0234E?style=flat&logo=nestjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat&logo=typescript&logoColor=white)
![Stellar](https://img.shields.io/badge/Stellar-7D00FF?style=flat&logo=stellar&logoColor=white)
![Soroban](https://img.shields.io/badge/Soroban_Smart_Contracts-7D00FF?style=flat&logo=stellar&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-3ECF8E?style=flat&logo=supabase&logoColor=white)
![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS_v4-06B6D4?style=flat&logo=tailwindcss&logoColor=white)
![Rust](https://img.shields.io/badge/Rust-000000?style=flat&logo=rust&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-000000?style=flat&logo=vercel&logoColor=white)

</div>

---

<div align="center">

### 🌐 Probá VELAR ahora → **[velar-web.vercel.app](https://velar-web.vercel.app/)**

_Prototipo funcional en Stellar Testnet — explorador público, flujo institucional del TSE y trazabilidad on-chain._

</div>

---

## El problema

En Costa Rica, los bonos de deuda de partidos políticos se traspasan en papel, sin registro verificable. No hay un registro público de quién es el dueño actual, cuántas veces cambió de manos ni a qué precio. El TSE no tiene visibilidad en tiempo real sobre estas operaciones, y los compradores no tienen garantías de transparencia.

**El resultado:** un mercado opaco donde la información depende de documentos físicos y la buena fe de las partes.

---

## La solución

VELAR convierte cada bono en un **token único en la blockchain de Stellar** — como un NFT institucional. La propiedad, el escrow durante el traspaso y todo el historial de cambios de dueño quedan registrados de forma **pública, inmutable y verificable** por cualquier persona.

---

## Tres actores, un flujo

| Actor | Rol en VELAR |
|---|---|
| **TSE** (Tribunal Supremo de Elecciones) | Emite bonos, supervisa traspasos, audita el historial completo, puede congelar |
| **Partido político** | Recibe bonos emitidos a su nombre, los pone en venta, confirma pagos |
| **Usuario / Comprador** | Compra bonos al partido o a otros usuarios, revende con trazabilidad completa |

Los administradores también disponen de `/tse/usuarios` para buscar el directorio, asignar roles en lote, administrar el acceso a cuentas y revisar cada cambio auditado.

---

## El flujo en 6 pasos

```
1. TSE emite el bono ────────────► Token minteado en Stellar, enviado al PARTIDO
2. PARTIDO publica el bono ──────► Visible en el marketplace
3. USUARIO solicita comprar ─────► Oferta registrada (con monto negociable)
4. PARTIDO acepta ───────────────► Token entra al ESCROW on-chain 🔒 (bloqueado)
5. USUARIO registra el pago ─────► Hash del comprobante físico guardado on-chain
6. PARTIDO confirma el pago ─────► Token liberado al nuevo dueño 🎉
```

Cada paso genera una **transacción inmutable en Stellar**, auditable públicamente en [stellar.expert](https://stellar.expert/explorer/testnet).

---

## Stack tecnológico

| Capa | Tecnología | Rol en VELAR | Dónde corre |
|---|---|---|---|
| **Frontend** | Next.js 16 · React · Tailwind CSS v4 | Shells de TSE, partido y comprador; explorador público | **Vercel** |
| **Backend** | NestJS · TypeScript | Lógica de negocio, firma de transacciones, auditoría | **Vercel** (serverless) |
| **Blockchain** | Stellar (capa 1) | Cada bono es un activo único; fuente de verdad de la propiedad | Stellar Testnet |
| **Smart contracts** | Soroban · Rust · WebAssembly | Contrato `VelarBond` con metadata on-chain | Stellar Testnet |
| **Escrow** | Cuenta de escrow de VELAR + Trustless Work | La cuenta de escrow retiene el token del bono; Trustless Work lleva el hito del pago (Single-Release) | Stellar Testnet |
| **Auth + Índice** | Supabase (Postgres · RLS) | Sesiones/JWT y cache de lectura; `audit_events` append-only | Supabase Cloud |
| **Tipos** | `@velar/types` | Contrato de tipos compartido entre web y API | Monorepo |

> Todo el proyecto es un monorepo TypeScript. **El frontend y el backend se despliegan en [Vercel](https://vercel.com)**; la verdad de la propiedad vive en Stellar, no en la base de datos.

---

## Cómo funciona cada tecnología

### Stellar — la blockchain

[Stellar](https://stellar.org) es una blockchain de capa 1 diseñada para movimiento de activos digitales. VELAR la eligió por tres razones:

- **Activos nativos sin contrato**: cualquier cuenta puede emitir un activo único (cantidad `1`, no divisible) sin necesidad de escribir código. Cada bono es un activo así — funcionalmente idéntico a un NFT pero sin gas fees. Cada bono nuevo sale de **su propia cuenta emisora**, que se bloquea (`masterWeight: 0`) en la misma transacción de emisión: nadie puede emitir una segunda unidad. Los bonos emitidos antes de este cambio siguen con la cuenta emisora de la plataforma.
- **Finality en ~5 segundos**: las transacciones son definitivas, sin reorganizaciones de bloque.
- **Fees mínimos**: fracciones de centavo por operación (no hay costos impredecibles como en Ethereum).

**"Ser dueño del bono" = tener ese token en una cuenta Stellar.** No hay base de datos que lo declare: la blockchain es la fuente de verdad.

---

### Soroban — contratos inteligentes en Rust

[Soroban](https://soroban.stellar.org) es el entorno de contratos inteligentes de Stellar, introducido en 2024. Los contratos se escriben en **Rust**, se compilan a **WebAssembly** y se ejecutan directamente en la blockchain.

VELAR tiene su propio contrato `VelarBond` (`contracts/velar-bond/`). Cada bono emitido puede tener **su propio contrato desplegado** con toda la metadata on-chain:

```rust
pub struct BondDetails {
    pub bond_id:            String,    // ID interno del bono
    pub party_id:           String,    // partido emisor
    pub certificate_number: String,    // número de certificado físico
    pub face_value:         i128,      // valor en colones
    pub interest_rate_bps:  u32,       // tasa de interés (basis points)
    pub maturity_date:      u64,       // vencimiento (unix timestamp)
    pub document_hash:      BytesN<32>,// SHA-256 del PDF del certificado
    pub current_owner:      Address,   // dueño actual (verificable on-chain)
    pub status:             Status,    // Active / InEscrow / Frozen / Sold
}
```

**Funciones del contrato:** `__constructor`, `transfer`, `freeze/unfreeze`, `set_in_escrow/set_active`, `details`, `current_owner`, `status`.

Si `SOROBAN_VELAR_BOND_WASM_HASH` no está configurado, el sistema usa solo Classic Assets (modo por defecto en desarrollo).

---

### Trustless Work — escrow como servicio

[Trustless Work](https://trustlesswork.com) es una API que despliega **contratos Soroban de escrow** sobre Stellar. Cuando un vendedor acepta una oferta:

1. El token del bono pasa a la **cuenta de escrow de VELAR** (la "canasta") y queda bloqueado ahí hasta que el vendedor confirme el pago.
2. Si Trustless Work está configurado, VELAR crea además un contrato escrow Single-Release y el comprador deposita **1 USDC de testnet** que representa el pago (TW en dev solo acepta USDC). El pago real del bono es en colones, fuera de la cadena.
3. Al confirmar el pago, la canasta entrega el token al comprador y Trustless Work aprueba el hito y paga el USDC al vendedor. Si la venta se cancela, el token vuelve al vendedor y el USDC al comprador.

Esto deja una **huella pública on-chain** del trade: `deployed → milestone completed → milestone approved`. Cualquier persona puede verificarlo abriendo el `escrow_contract_id` en [stellar.expert](https://stellar.expert/explorer/testnet). Trustless Work es opcional: si falla o no está configurado, la venta sigue solo con la canasta.

---

### Supabase — autenticación e índice

Supabase maneja **solo dos cosas**:

1. **Auth**: usuarios, sesiones, JWTs. La clave `anon` solo se usa en el frontend para login/signup; todas las operaciones críticas las ejecuta el backend con la `service_role` key.
2. **Índice**: Postgres actúa como cache de lectura rápida para el frontend. Si Postgres se pierde, el estado real de los bonos se puede reconstruir desde Stellar.

La tabla `audit_events` es **append-only** por política RLS — no se puede actualizar ni borrar. Es el registro inmutable de todas las acciones del sistema.

---

### NestJS — el backend

El backend (`apps/api`) es un servidor [NestJS](https://nestjs.com) con TypeScript que actúa como intermediario entre el frontend y la blockchain:

- Valida JWTs de Supabase en cada request (`AuthGuard`)
- Firma transacciones Stellar usando las wallets custodiales del servidor
- Coordina el flujo de 6 pasos, emitiendo eventos de auditoría en cada acción
- Expone endpoints REST para TSE, partidos y compradores según su rol

**Módulos:** `bonds`, `transfers`, `escrow` (Stellar + Soroban + Trustless Work), `analytics`, `audit`, `parties`, `reports`, `explorer`.

---

### Next.js — el frontend

El frontend (`apps/web`) usa [Next.js](https://nextjs.org) 16 con App Router y [Tailwind CSS](https://tailwindcss.com) v4. Tiene tres shells visuales separados:

- **Shell del comprador** — marketplace, mis bonos, negociaciones, trazabilidad
- **Shell del partido** — mis bonos, solicitar bonos, negociaciones, reportes al TSE
- **Shell del TSE** — emisión, registros, revisión, analytics, auditoría, escrows, retiros

La autenticación y la protección de rutas corre en el middleware de Next.js (`middleware.ts`) contra Supabase.

---

## Arquitectura del monorepo

```
VELAR/
├── apps/
│   ├── api/                # NestJS: lógica de negocio + integración Stellar/Soroban/TW
│   └── web/                # Next.js: UI para TSE, partidos y compradores
├── contracts/
│   └── velar-bond/         # Contrato Soroban en Rust (VelarBond)
├── packages/
│   └── types/              # @velar/types: tipos TypeScript compartidos (fuente de verdad)
├── supabase/
│   └── migrations/         # Schema SQL versionado (append-only)
└── docs/                   # Documentación técnica detallada
    ├── AGENTS.md            # Reglas para contribuidores y agentes IA
    ├── BACKEND.md           # Estado del backend
    ├── FRONTEND_GUIDE.md    # Guía del frontend
    ├── SOROBAN.md           # Contratos Soroban
    ├── WEB3.md              # Conceptos Web3 aplicados
    └── DEMO.md              # Cómo probar el flujo completo
```

---

## Cómo correrlo

**Requisitos:** Node.js 22+ (Node 20 no funciona con el cliente de Supabase).

```bash
# 1. Instalar dependencias
npm install

# 2. Configurar variables de entorno
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
# Editar con tus claves de Supabase

# 3. Levantar API y frontend en paralelo
npm run dev
# API en http://localhost:3001/api
# Web en http://localhost:3000
```

### Probar sin frontend

El backend incluye una consola HTML con botones para ejecutar el flujo completo:

```
http://localhost:3001/api/console
```

O desde la terminal:

```bash
npm run demo:flow         # flujo completo con cuentas sembradas
npm run demo:register     # crea partido + usuario nuevos y corre el flujo
```

---

## Despliegue

VELAR está desplegado en **Vercel**:

- **Web (Next.js):** [velar-web.vercel.app](https://velar-web.vercel.app/)
- **API (NestJS serverless):** definida en [`vercel.api.json`](vercel.api.json), sirviendo `api/index.ts` con los tipos y el build del backend.

Cada push a `main` dispara el pipeline de CI y el redeploy automático en Vercel.

---

## Contribuir

Ver [CONTRIBUTING.md](CONTRIBUTING.md) y el [ROADMAP.md](ROADMAP.md) para saber qué tareas están abiertas.

---

<div align="center">

**Hecho para la comunidad Stellar 🚀 · Trazabilidad pública, verificable y en tiempo real.**

[🌐 Demo en vivo](https://velar-web.vercel.app/) · [📄 Docs](docs/) · [🗺️ Roadmap](ROADMAP.md)

</div>

> ⚠️ Testnet / demo. Las wallets son de custodia sin dinero real. No usar en producción sin auditoría de seguridad.

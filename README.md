![VELAR](docs/banner.png)

# VELAR

Bonos de partidos políticos convertidos en tokens de Stellar, con historial público y verificable. Hoy funciona en testnet.

[![CI](https://github.com/Velar-Bonds/Velar/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Velar-Bonds/Velar/actions/workflows/ci.yml)

**Demo:** [velar-web.vercel.app](https://velar-web.vercel.app/)

En Costa Rica los bonos de partidos políticos cambian de dueño en papel. VELAR convierte cada bono en un activo único en Stellar, para que cualquiera pueda revisar de quién es y cómo llegó ahí.

## Estructura

| Ruta | Qué es |
|---|---|
| `apps/api` | API en NestJS: negocio, firma de transacciones y auditoría |
| `apps/web` | Web en Next.js: TSE, partido, comprador y explorador público |
| `packages/types` | Tipos y validaciones compartidas entre API y web |
| `packages/ui` | Componentes de interfaz |
| `apps/ui-sandbox` | Galería para ver los componentes sin levantar la app |
| `packages/config` | Configuración compartida de ESLint y TypeScript |
| `contracts/velar-bond` | Contrato de Soroban en Rust |
| `supabase/migrations` | Base de datos, solo se agregan migraciones |
| `docs` | Arquitectura, guías y plan de Instawards |

## Correrlo

Hace falta Node 22.

```bash
npm install
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
npm run dev
```

La web queda en `http://localhost:3000` y la API en `http://localhost:3001/api`.

## Antes de abrir un PR

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

## Ramas

`main` es la versión en vivo. El trabajo diario entra por PR a `develop` y pasa a `main` con cada entrega.

## Contribuir

Los pasos están en [CONTRIBUTING.md](CONTRIBUTING.md) y las tareas en los [issues](https://github.com/Velar-Bonds/Velar/issues).

- [Arquitectura](docs/arquitectura.md)
- [Reglas para agentes](docs/AGENTS.md)
- [Plan de Instawards](docs/instawards)

Es un prototipo en testnet, sin dinero real.

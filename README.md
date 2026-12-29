![VELAR](docs/banner.png)

# VELAR

Bonos de partidos políticos convertidos en tokens de Stellar, con historial público y verificable. Hoy funciona en testnet.

[![CI](https://github.com/Velar-Bonds/Velar/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Velar-Bonds/Velar/actions/workflows/ci.yml)

**Demo:** [velar-web.vercel.app](https://velar-web.vercel.app/)

## El problema

En Costa Rica los bonos de partidos políticos cambian de dueño en papel. No hay un registro público que diga de quién es cada bono ni cómo llegó ahí.

## La solución

Cada bono es un activo único en Stellar. La propiedad, la retención durante la venta y los cambios de dueño quedan en la cadena y cualquiera los puede revisar en [stellar.expert](https://stellar.expert/explorer/testnet).

| Actor | Qué hace |
|---|---|
| Tribunal Supremo de Elecciones | Emite bonos, supervisa y puede congelar |
| Partido político | Recibe bonos, los vende y confirma pagos |
| Comprador | Compra y revende con historial completo |

## Qué hay en este repo

Aquí están las partes abiertas de VELAR, las que se pueden revisar, reutilizar y mejorar por separado. La aplicación completa se desarrolla aparte.

| Ruta | Qué es |
|---|---|
| `contracts/velar-bond` | Contrato del bono, en Rust con Soroban |
| `packages/ui` | Componentes de interfaz en React |
| `packages/types` | Tipos y validaciones compartidas |
| `packages/config` | Configuración de ESLint y TypeScript |
| `apps/ui-sandbox` | Galería para ver y probar los componentes |
| `docs/instawards` | Plan de trabajo de Instawards |

## Correrlo

Hace falta Node 22. No se necesitan cuentas, llaves ni base de datos.

```bash
npm install
npm run dev
```

La galería de componentes queda en `http://localhost:5173`.

Para el contrato hace falta Rust:

```bash
cd contracts/velar-bond
cargo test
```

## Contribuir

Los pasos están en [CONTRIBUTING.md](CONTRIBUTING.md) y las tareas abiertas en los [issues](https://github.com/Velar-Bonds/Velar/issues).

Es un prototipo en testnet, sin dinero real.

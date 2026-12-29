# Arquitectura

| Pieza | Tecnología | Dónde corre | Responsabilidad |
|---|---|---|---|
| `apps/web` | Next.js 16 | Vercel | Pantallas de TSE, partido y comprador, y verificación pública |
| `apps/api` | NestJS 11 | Vercel, por `api/index.ts` y `vercel.api.json` | Reglas de negocio, roles, firma y auditoría |
| Base de datos | Postgres | Supabase | Perfiles, bonos, transferencias, reportes y auditoría |
| Sesión | Supabase Auth | Supabase | Correo y contraseña |
| `contracts/velar-bond` | Soroban, Rust | Stellar testnet | Datos y estado del bono en la cadena |
| Pagos en garantía | Trustless Work | Stellar testnet | Hito del pago con USDC de prueba |

La web nunca habla con las tablas: pide todo a la API. La propiedad del bono vive en Stellar.

## Módulos de la API

`auth`, `users`, `parties`, `bonds`, `transfers`, `escrow`, `explorer`, `provenance`, `audit`, `reports`, `analytics`, `notifications` y `health`.

## Reglas

- La autenticación es global. Un endpoint público lo dice a propósito.
- Toda acción crítica escribe en `audit_events`, que solo permite agregar.
- Una migración aplicada no se edita.
- Los tipos compartidos se cambian en `packages/types` y se revisan los dos lados en el mismo PR.

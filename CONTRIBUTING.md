# Contribuir a VELAR

Gracias por querer ayudar.

## Pasos

1. Elegí un [issue](https://github.com/Velar-Bonds/Velar/issues) y comentá que lo querés tomar. Esperá a que te lo asignen.
2. Hacé un fork y creá tu rama desde `develop`: `feat/`, `fix/`, `docs/`, `test/` o `chore/`.
3. Hacé solo lo que pide el issue. Un issue es un PR.
4. Corré las pruebas.
5. Abrí el PR hacia `develop`, no hacia `main`. Título y descripción en inglés, con `Closes #` y el número del issue.

Un PR se mezcla con el CI en verde y la revisión de quien mantiene el repo. Si un issue asignado pasa 7 días sin avances, se libera.

## Ramas

| Rama | Para qué |
|---|---|
| `main` | Versión en vivo. Solo recibe PR desde `develop` |
| `develop` | Trabajo diario. Aquí van todos los PR |

## Correrlo

Hace falta Node 22.

```bash
npm install
npm run dev --workspace @velar/ui-sandbox
```

Eso abre la galería de componentes, sin cuentas ni llaves. Para la app completa hace falta un proyecto propio de Supabase con las migraciones de `supabase/migrations`:

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
npm run dev
```

No se comparten credenciales del proyecto en vivo.

## Antes de abrir el PR

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

Si tocaste el contrato:

```bash
cd contracts/velar-bond
cargo test
```

## Zonas del equipo

Estas partes las cambia solo el equipo, salvo que el issue lo pida:

- Llaves, firma de transacciones y escrow.
- Autenticación y roles.
- Migraciones de la base.
- Lógica del contrato. Los tests del contrato sí son bienvenidos.

## Reglas

- No subas llaves, contraseñas, archivos `.env` ni archivos compilados.
- Una migración aplicada no se edita: se crea otra.
- `audit_events` solo permite agregar.
- La web nunca usa la llave `service_role`.
- Los componentes usan los colores del tema, funcionan con teclado y se ven bien en claro y oscuro.
- Los cambios visuales llevan captura de antes y después.
- Si usás IA, revisá y entendé todo lo que mandás.

## Seguridad

Si encontrás una falla de seguridad, no abras un issue con el detalle. Escribile en privado a quien mantiene el repo.

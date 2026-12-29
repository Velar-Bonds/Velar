# Contribuir a VELAR

Gracias por querer ayudar. Todo lo que hay en este repo se puede correr sin cuentas ni llaves.

## Pasos

1. Elegí un [issue](https://github.com/Velar-Bonds/Velar/issues) y comentá que lo querés tomar. Esperá a que te lo asignen.
2. Hacé un fork y una rama: `feat/`, `fix/`, `docs/`, `test/` o `chore/`.
3. Hacé el cambio, solo de lo que pide el issue.
4. Corré las pruebas.
5. Abrí un PR hacia `main`, con título y descripción en inglés y `Closes #` con el número del issue.

## Preparar el proyecto

Hace falta Node 22.

```bash
npm install
npm run dev
```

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

## Componentes

- Van en `packages/ui/src` y se exportan desde `index.ts`.
- Usan los colores del tema, sin valores fijos.
- Funcionan con teclado, lector de pantalla y en claro y oscuro.
- Tienen su prueba en `packages/ui/tests`, con revisión de accesibilidad.
- Se agregan a la galería en `apps/ui-sandbox/src/App.tsx`.
- Los cambios visuales llevan captura de antes y después en el PR.

## Contrato

- Cada función que cambia algo exige la firma de quien corresponde.
- Cada error nuevo tiene un test que lo provoca.
- Un bono congelado no puede cambiar de dueño.
- Todo es en testnet.

## Tipos

Un cambio en `packages/types` afecta a la aplicación completa. Si rompe algo que ya existe, explicalo en el PR.

## Seguridad

No subas llaves, contraseñas ni archivos `.env`. Si encontrás una falla de seguridad, no abras un issue con el detalle: escribile en privado a quien mantiene el repo.

# Reglas para agentes

Este repo tiene las partes abiertas de VELAR: el contrato, los componentes, los tipos y la documentación pública.

- Leé `CONTRIBUTING.md` antes de cambiar algo.
- Hacé solo lo que pide el issue. Lo demás va en otro PR.
- No agregues una API, una base de datos ni servicios externos: no van en este repo.
- No subas llaves, contraseñas, archivos `.env` ni archivos compilados.
- En el contrato, no quites ni aflojes una validación de firma o de estado.
- No cambies un tipo público de `packages/types` sin explicarlo.
- Corré `npm run lint`, `npm run typecheck`, `npm test` y `npm run build` antes de terminar. Si tocaste el contrato, también `cargo test`.
- Títulos y descripciones de PR en inglés. Textos de la interfaz en español.

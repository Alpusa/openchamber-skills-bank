# ADR-003: Refactorización a arquitectura limpia por capas

- **Fecha:** 2026-12-16
- **Estado:** Aceptado
- **Relacionado:** ADR-001 (extensión ligera), ADR-002 (UI, proyecto, uso)

[English](../../en/decisions/ADR-003-clean-architecture-refactor.md) · **Español**

## Contexto

Tras varias iteraciones funcionales, `src/main.js` concentraba ~2.350 líneas y ~60 funciones mezclando:

- reglas y selectores de negocio;
- acceso a archivos, almacenamiento y servicios de OpenChamber;
- estado de UI y renderizado DOM;
- gestión de foco, toasts, diálogos y eventos.

Eso dificultaba el testeo, aumentaba el riesgo de regresiones y hacía costoso incorporar cambios visuales o funcionales.

## Decisión

Aplicar una separación por capas con dependencias hacia dentro:

1. `src/domain/`: lógica pura (configuración JSONC/reglas por ID, frontmatter/selectores de skills, agregación de uso).
2. `src/application/`: casos de uso con puerto `host` inyectado (banco, descubrimiento, configuración/consentimiento del proyecto, eventos de uso, importación).
3. `src/infrastructure/`: adaptador de OpenChamber (`connectHost`, `applyHostReady`).
4. `src/ui/`: render por dominio funcional (`render-overview`, `render-packages`, `render-skills`, `render-project`, `render-usage`, `import-dialog`, `shell`, `feedback`, `elements`, `format`, `i18n`, `render-all`).
5. `src/main.js`: composition root, estado, acciones (`app.actions`), suscripción de eventos y arranque.

Los módulos UI reciben un objeto `app` con `{ host, state, els, actions }` y no importan `main.js`.

## Consecuencias

- `main.js` baja de ~96 KB a ~36 KB y queda como orquestador.
- Los selectores de skills y la agregación de uso son funciones puras reutilizables y testeables.
- El acceso a OpenChamber queda aislado en infrastructure/application; el dominio no depende de SDK ni DOM.
- Se conservaron las pruebas existentes (actualizando imports) y el bundle esbuild IIFE sin cambios de comportamiento.
- Plugin (`plugin/index.js`), servicio (`service/main.js`/`service/bundle.mjs`) y CLI de backfill (`scripts/*`) mantienen su contrato independiente.
- Regla de mantenimiento: la lógica nueva va al dominio; las operaciones de host a aplicación; el render a UI; `main.js` solo conecta.
- Estado actual v0.7.0: 34 pruebas, interfaz/documentación bilingües, policies canónicas `skill.use` y servicio empaquetado.

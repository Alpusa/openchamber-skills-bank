# Arquitectura de OpenChamber Skills Bank

[English](../en/architecture.md) · **Español**

## Resumen

La extensión se organiza con **arquitectura limpia por capas** y dependencias hacia dentro. La UI en DOM vanilla, los servicios de aplicación y la infraestructura de OpenChamber dependen del dominio; el dominio no conoce OpenChamber, el DOM ni el sistema de archivos.

```text
main.js  (composition root + controllers)
  ├─ infrastructure/openchamber-host.js
  ├─ application/*
  └─ ui/* ──────────────┐
        │               │
        ▼               ▼
     domain/*  ◄─────────┘
```

## Capas y reglas de dependencia

### 1. Dominio (`src/domain/`)
Lógica pura y determinista, sin E/S ni APIs del host:

- `config.js`: normalización de rutas del banco, parseo JSONC lógico, `policies` nativas de OpenCode (`action: "skill.use"`, `allow`/`deny` por ID), migración de reglas antiguas de skills en `permissions`/`experimental.policies`, coincidencia con wildcards (`*`/`?`) y construcción/edición del objeto de configuración.
- `skills.js`: tokens, frontmatter YAML, creación de modelos de skill y selectores derivados (filtros, categorías, cobertura de paquetes, activas, presupuesto, uso por skill).
- `packages.js`: registros de paquetes aplicados y planes puros de aplicar/quitar (conserva skills previas y vínculos compartidos entre paquetes aplicados).
- `usage.js`: parseo/deduplicación/retención de eventos y agregación temporal (ranking, heatmap, tendencia, filtros por proyecto, día y hora).

Regla: ningún archivo de `domain/` importa `application/`, `ui/`, `infrastructure/` ni `@openchamber/sdk`.

### 2. Aplicación (`src/application/`)
Casos de uso que orquestan dominio y puertos del host:

- `bank-service.js`: cargar el banco (`skills/`, `catalog.json`, `packages.json`) y leer el contenido de una skill.
- `discovery-service.js`: escanear fuentes de skills del proyecto y clasificarlas entre banco, externas y no legibles.
- `project-service.js`: leer/escribir la configuración nativa del proyecto, persistir policies `skill.use` por ID y almacenar consentimiento por proyecto.
- `usage-service.js`: leer/escribir/limpiar eventos locales y solicitar el backfill al servicio de la extensión.
- `import-service.js`: inspeccionar/importar skills externas al banco mediante el servicio local y registrar procedencia/licencia en `catalog.json`. El formato del banco está documentado en [`bank-format.md`](./bank-format.md).

Los servicios reciben el objeto `host` como puerto (inyección de dependencias); no crean el cliente de OpenChamber.

### 3. Infraestructura (`src/infrastructure/`)
- `openchamber-host.js`: único módulo del panel que importa `@openchamber/sdk` y `@openchamber/sdk/ui` (`connectHost`, `applyHostReady`, errores del host).

### 4. Presentación (`src/ui/`)
Renderizado y feedback desacoplados de las acciones:

- `elements.js`: mapa único de nodos del DOM.
- `format.js`: formateo de tokens, fechas de uso, bytes y errores (locale según el idioma activo de la UI).
- `i18n.js`: diccionarios `es`/`en` con paridad de claves, reglas de plural, interpolación, resolución `auto`/`es`/`en` y traducción de atributos estáticos (`data-i18n*`).
- `feedback.js`: toasts, confirmaciones (`<dialog>`), banner de errores, paneles de ayuda/ruta y claves de foco estáticas.
- `shell.js`: visibilidad de layout compacto/expandido, pestañas y modo diálogo del detalle.
- `render-overview.js`: KPIs, resumen de presupuesto, filtros de estado y controles.
- `render-packages.js`: tarjetas de paquetes y estados.
- `render-skills.js`: lista semántica de skills y detalle con vista previa de `SKILL.md`.
- `render-project.js`: cruce de skills del proyecto, consentimiento y acceso a importación.
- `render-usage.js`: analítica, gráficas accionables y filtros temporales.
- `import-dialog.js`: formulario de importación, vista previa y sincronización de estado ocupado.
- `render-all.js`: coordinación del render, captura/restauración de foco y scroll.

Los módulos de UI no importan `main.js`; reciben `app` (`host`, `state`, `els`, `actions`) y llaman casos de uso a través de `app.actions`.

### 5. Composition root (`src/main.js`)
- Crea `host`, `els` y el estado único.
- Registra las acciones (`app.actions`) que combinan servicios de aplicación, dominio y render.
- Suscribe eventos del DOM y de `host.onReady`.
- Detecta el proyecto actual, gestiona layout, idioma y la carga inicial.

## Flujos principales

### Activar/desactivar skills
`ui` → `app.actions.toggleSkill` → `persistActive` → `application/project-service.persistProjectConfig` → `domain/config.buildNextConfig` (escribe `policies` canónicas con `action: "skill.use"` y migra reglas antiguas) → `host.writeFile`.

### Cruce de skills del proyecto
`loadAll` → `application/discovery-service.discoverProjectSkills` → `domain/skills` (frontmatter/tokens) → estado `discovered` → `ui/render-project`.

### Analítica de uso
- Escritura: extensión (`usage-service.appendExtensionEvent`), plugin (`plugin/index.js` escribe JSONL) y backfill (`service/main.js` → `scripts/backfill-core.mjs`).
- Lectura: `usage-service.readUsageEvents` → `domain/usage.aggregateUsage` → `ui/render-usage`.

### Invocación manual
`ui/render-skills` → `app.actions.invokeSkill` → `bank-service.loadSkillContent` → `domain/skills.splitFrontmatter` → `host.compose` + registro de evento manual.

### Importación al banco
`ui/render-project` / `import-dialog` → `inspectSkillViaService` → `importSkillViaService` → `registerImportedSkill` (`catalog.json`) → `finalizeSkillMoveViaService` opcional → rollback con `rollbackImportedSkillViaService` si falla el registro del catálogo.

### Cambio de idioma
`#langSelect` → `state.language` → `setLanguage` + `applyStaticTranslations` + `renderAll` (repinta UI dinámica, vista previa de importación y etiqueta de proyecto).

## Servicio local empaquetado

`service/main.js` (código fuente) se empaqueta con esbuild en `service/bundle.mjs` (`npm run build:service`), que es el `entry` declarado en el manifiesto. El bundle incluye `jsonc-parser` y los módulos locales, de modo que el runtime de OpenChamber no depende de `node_modules`. El handler HTTP se exporta como `createServiceServer({ token, allowedBankRoots })`; cuando se ejecuta como entrypoint arranca en `127.0.0.1` con el token de entorno y es fail-closed (rechaza todas las peticiones si no hay token configurado).

Validaciones del servicio: `bankPath` debe resolver a una raíz de banco permitida y existir; los directorios de proyecto deben ser absolutos y existir; `sourcePath` se valida al resolver la skill (`SKILL.md` resuelve a la carpeta completa de la skill, mientras que otros `.md` son skills planas); el destino siempre es `<banco>/skills/<id>` (ID validado); `/finalize-skill-move` exige `id` y checksum de 64 hex que coincida con la copia del banco y con el origen; `/rollback-skill-import` valida el backup dentro de `.backups` antes de modificar el banco; `/backfill` solo acepta la base y salida por defecto. Las pruebas HTTP inyectan raíces permitidas temporales.

## Pruebas

- `test/config.test.mjs`: normalización de rutas, policies canónicas `skill.use`, migración legada, preservación de JSONC y wildcards.
- `test/config-wildcards.test.mjs`: `skillEffect` con formato canónico, experimental y legado (patrones `*` y `?`).
- `test/packages.test.mjs`: planes de aplicar/quitar paquetes, restauración base, vínculos compartidos y normalización de registros inválidos.
- `test/bank.test.mjs`: frontmatter, tokens, carga de banco con host simulado y estado vacío si falta `skills/`.
- `test/discover.test.mjs`: detección y clasificación de skills externas y fuentes no legibles.
- `test/usage.test.mjs`: parseo/deduplicación, agregados, filtros por proyecto/día/hora y persistencia de eventos.
- `test/import-service.test.mjs`: inspección, copia, move en dos fases, rutas a `SKILL.md` de carpeta, rollback, JSONC, preservación/corrupción de catálogo y fallo de rename.
- `test/service-http.test.mjs`: auth, fail-closed sin token, validación de rutas, inspección/importación, finalize y rollback vía HTTP.
- `test/i18n.test.mjs`: paridad de claves es/en, interpolación, plurales y resolución de idioma.

Las suites usan dobles del puerto `host` o un servidor HTTP temporal; no requieren OpenChamber en ejecución. Suite actual: 38 pruebas.

## Antes / después de la refactorización

| Métrica | Antes | Después |
|---|---|---|
| `src/main.js` | 96 KB / 2.354 líneas con E/S, dominio, estado y 60+ funciones de render | ~36 KB como composition root y controladores |
| Capas | `src/*.js` planos y mezcla de UI/host/lógica | `domain/`, `application/`, `ui/`, `infrastructure/` |
| Dependencia del SDK | `main.js`, `usage.js`, etc. | Solo `infrastructure/openchamber-host.js` (panel) y entrypoints plugin/service |
| Selectores y reglas | Dentro de `main.js` | Módulos puros reutilizables y testeables |

## Criterios de mantenimiento

1. Nueva lógica de negocio → `src/domain/` con pruebas unitarias.
2. Nueva operación con `host` → `src/application/` (sin DOM).
3. Nuevo componente/pantalla → `src/ui/render-*.js`; nunca importar `main.js`.
4. `main.js` solo orquesta: estado, acciones, eventos y arranque.
5. No añadir dependencias de runtime fuera de las ya declaradas (`@openchamber/sdk`, `jsonc-parser`, `yaml`).
6. Mantener bundling IIFE con `npm run build`; versionar `panel/main.js` y `service/bundle.mjs`.
7. Todo texto visible para el usuario debe añadirse a los diccionarios `es` y `en` en `src/ui/i18n.js`; `test/i18n.test.mjs` exige paridad de claves.

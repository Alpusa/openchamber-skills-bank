# Arquitectura de OpenChamber Skills Bank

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

- `config.js`: normalización de rutas del banco, parseo JSONC lógico, reglas de permisos por ID (`allow`/`deny`), construcción y edición del objeto de configuración.
- `skills.js`: tokens, frontmatter YAML, creación de modelos de skill y selectores derivados (filtros, categorías, cobertura de paquetes, activas, presupuesto, uso por skill).
- `usage.js`: parseo/deduplicación/retención de eventos y agregación temporal (ranking, heatmap, tendencia, filtros por proyecto, día y hora).

Regla: ningún archivo de `domain/` importa `application/`, `ui/`, `infrastructure/` ni `@openchamber/sdk`.

### 2. Aplicación (`src/application/`)
Casos de uso que orquestan dominio y puertos del host:

- `bank-service.js`: cargar el banco (`skills/`, `catalog.json`, `packages.json`) y leer el contenido de una skill.
- `discovery-service.js`: escanear fuentes de skills del proyecto y clasificarlas entre banco, externas y no legibles.
- `project-service.js`: leer/escribir la configuración nativa del proyecto, persistir reglas por ID y almacenar consentimiento por proyecto.
- `usage-service.js`: leer/escribir/limpiar eventos locales y solicitar el backfill al servicio de la extensión.
- `import-service.js`: inspeccionar/importar skills externas al banco mediante el servicio local y registrar procedencia/licencia en `catalog.json`. El formato del banco está documentado en `docs/bank-format.md`.

Los servicios reciben el objeto `host` como puerto (inyección de dependencias); no crean el cliente de OpenChamber.

### 3. Infraestructura (`src/infrastructure/`)
- `openchamber-host.js`: único punto que importa `@openchamber/sdk` y `@openchamber/sdk/ui` (`connectHost`, `applyHostReady`, errores del host).

### 4. Presentación (`src/ui/`)
Renderizado y feedback desacoplados de las acciones:

- `elements.js`: mapa único de nodos del DOM.
- `format.js`: formateo de tokens, fechas de uso y errores.
- `feedback.js`: toasts, confirmaciones (`<dialog>`), banner de errores, paneles de ayuda/ruta y claves de foco estáticas.
- `shell.js`: visibilidad de layout compacto/expandido, pestañas y modo diálogo del detalle.
- `render-overview.js`: KPIs, resumen de presupuesto, filtros de estado y controles.
- `render-packages.js`: tarjetas de paquetes y estados.
- `render-skills.js`: lista semántica de skills y detalle con vista previa.
- `render-project.js`: cruce de skills del proyecto y consentimiento.
- `render-usage.js`: analítica, gráficas accionables y filtros temporales.
- `render-all.js`: coordinación del render, captura/restauración de foco y scroll.

Los módulos de UI no importan `main.js`; reciben `app` (`host`, `state`, `els`, `actions`) y llaman casos de uso a través de `app.actions`.

### 5. Composition root (`src/main.js`)
- Crea `host`, `els` y el estado único.
- Registra las acciones (`app.actions`) que combinan servicios de aplicación, dominio y render.
- Suscribe eventos del DOM y de `host.onReady`.
- Detecta el proyecto actual, gestiona el layout y arranca la carga inicial.

## Flujos principales

### Activar/desactivar skills
`ui` → `app.actions.toggleSkill` → `persistActive` → `application/project-service.persistProjectConfig` → `domain/config.buildNextConfig` → `host.writeFile`.

### Cruce de skills del proyecto
`loadAll` → `application/discovery-service.discoverProjectSkills` → `domain/skills` (frontmatter/tokens) → estado `discovered` → `ui/render-project`.

### Analítica de uso
- Escritura: extensión (`usage-service.appendExtensionEvent`), plugin (`plugin/index.js` escribe JSONL) y backfill (`service/main.js` → `scripts/backfill-core.mjs`).
- Lectura: `usage-service.readUsageEvents` → `domain/usage.aggregateUsage` → `ui/render-usage`.

### Invocación manual
`ui/render-skills` → `app.actions.invokeSkill` → `bank-service.loadSkillContent` → `domain/skills.splitFrontmatter` → `host.compose` + registro de evento manual.

## Pruebas

- `test/config.test.mjs`: normalización de rutas y reglas por ID, migración y preservación de JSONC.
- `test/bank.test.mjs`: frontmatter, tokens y carga de banco con host simulado.
- `test/discover.test.mjs`: detección y clasificación de skills externas y fuentes no legibles.
- `test/usage.test.mjs`: parseo/deduplicación, agregados, filtros por proyecto/día/hora y persistencia de eventos.

Las suites usan dobles del puerto `host`; no requieren OpenChamber en ejecución.

## Antes / después de la refactorización

| Métrica | Antes | Después |
|---|---|---|
| `src/main.js` | 96 KB / 2.354 líneas con E/S, dominio, estado y 60+ funciones de render | ~27 KB como composition root y controladores |
| Capas | `src/*.js` planos y mezcla de UI/host/lógica | `domain/`, `application/`, `ui/`, `infrastructure/` |
| Dependencia del SDK | `main.js`, `usage.js`, etc. | Solo `infrastructure/openchamber-host.js` (panel) y entrypoints plugin/service |
| Selectores y reglas | Dentro de `main.js` | Módulos puros reutilizables y testearles |

## Criterios de mantenimiento

1. Nueva lógica de negocio → `src/domain/` con pruebas unitarias.
2. Nueva operación con `host` → `src/application/` (sin DOM).
3. Nuevo componente/pantalla → `src/ui/render-*.js`; nunca importar `main.js`.
4. `main.js` solo orquesta: estado, acciones, eventos y arranque.
5. No añadir dependencias de runtime fuera de las ya declaradas (`@openchamber/sdk`, `jsonc-parser`, `yaml`).
6. Mantener bundling IIFE con `npm run build`; `panel/main.js` se versiona.

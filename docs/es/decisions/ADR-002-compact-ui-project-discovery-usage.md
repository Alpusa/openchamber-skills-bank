# ADR-002: UI compacta, contexto automático de proyecto, skills externas y analítica de uso

- **Fecha:** 2026-12-16
- **Estado:** Aceptado
- **Relacionado:** ADR-001 (extensión ligera sobre configuración nativa de OpenCode V2)

[English](../../en/decisions/ADR-002-compact-ui-project-discovery-usage.md) · **Español**

## Contexto

La primera UI de la extensión escondía paquetes y filtros en el panel compacto, no distinguía skills ya existentes en el proyecto y la configuración `deny *` podía ocultar skills ajenas al banco. Además se quería medir uso por skill a lo largo del tiempo (cuáles se usan más y en qué momentos) sin depender de datos de conversación.

## Decisiones

### 1. Detección automática del proyecto
- La extensión deriva el proyecto de `ctx.surface` y `ctx.directory` (`host.onReady`/`onDirectory`).
- Cambios de proyecto recargan configuración, skills detectadas y consentimiento.
- Sin proyecto abierto se muestra un estado vacío claro y los controles de proyecto quedan deshabilitados.

### 2. Dos layouts adaptados al contexto
- `ctx.surface === "panel"` o ancho estrecho → **compacto**: resumen de una línea, pestañas `Skills / Paquetes / Proyecto / Uso`, controles visibles y detalle a pantalla completa.
- Página amplia → **expandido B+**: 3 columnas (paquetes, lista, detalle) + vistas `Proyecto` y `Uso`.

### 3. Policies explícitas por ID
- En vez de `deny *` + allows, se escriben entradas `policies` con `action: "skill.use"` por skill gestionada (banco + externas autorizadas): `allow` activas, `deny` inactivas.
- Se elimina la regla comodín previa de la extensión y se preservan policies/permisos ajenos y reglas de skills no gestionadas; las reglas antiguas en `permissions` / `experimental.policies` se migran automáticamente al guardar.

### 4. Cruce de skills existentes con consentimiento
- `src/application/discovery-service.js` escanea `.claude/skills`, `.agents/skills`, `.opencode/skills` y rutas locales del array `skills` (con apoyo del servicio local para junctions/symlinks).
- Clasifica: en banco y proyecto, solo en proyecto (externas), y fuentes no legibles.
- Las externas no se tocan hasta que el usuario pulsa **Permitir gestión**; el consentimiento se guarda por proyecto en `host.storage`.
- Gestionar solo añade/quita reglas de permiso; no copia ni modifica archivos externos.

### 5. Analítica de uso local
- **Sin plugin**: la extensión registra invocaciones manuales (botón Invocar) y cambios de activación.
- **Con plugin OpenCode opcional** (`plugin/index.js`, manifest `opencodePlugin`): hook `ctx.tool.hook("execute.before")` detecta `tool === "skill"` e input `{ id }`, y escribe una línea JSONL en `~/.opencode-skills-bank/usage/events-plugin.jsonl`.
- La extensión lee los JSONL de extensión, plugin y backfill, deduplica por `callId`, agrega por proyecto/skill/día/hora y aplica retención de 90 días a eventos nuevos.
- Se registran solo metadatos (timestamp, proyecto, sesión, ID de skill, trigger); nunca prompts ni contenido. Hay borrado de historial.
- Métricas: ranking, tokens estimados (`bodyTokens × invocaciones`), heatmap 7×24, tendencia, activas sin uso e inactivas con uso manual.
- **Importar historial integrado**: `service/main.js` expone `POST /backfill` y lee la base local de OpenCode (`opencode.db`, sesiones V1 y V2) con `node:sqlite` para generar `events-backfill.jsonl`; el botón de la pestaña Uso lo invoca vía `host.serviceRequest` sin depender de un CLI externo.

## Resultados de validación (OpenCode 2.4.6)

- Permisos por ID: con `allow alpha`, `deny beta` y una skill local `local-gamma`, el modelo vio `alpha` y `local-gamma`, no `beta`; `--standalone` confirmó que no se ocultan skills ajenas.
- Plugin: `execute.before` recibe `tool: "skill"`, `input: { id }`, `sessionID`, `id` (callId), y `ctx.location.project.canonical`; el evento JSONL se escribió correctamente.
- Validación inicial: 12/12 pruebas OK; build esbuild OK; manifiesto/patrones validados con `@openchamber/sdk`. Estado actual v0.7.0: 34/34 pruebas, policies canónicas `skill.use`, servicio local empaquetado e interfaz/documentación bilingües.

## Consecuencias

- La extensión requiere permisos adicionales al actualizar: patrón `~/.opencode-skills-bank/**` y **Añadir un plugin a OpenCode**.
- El plugin corre dentro de OpenCode y solo escribe el archivo de uso; si falla, OpenCode sigue funcionando.
- Los tokens por skill son estimados (cuerpo × invocaciones), no una atribución exacta del proveedor.
- Nota de seguridad/compatibilidad del servicio local: escucha solo en loopback, es fail-closed con el token del host y valida raíces/rutas permitidas del banco (v0.7.0).
- Mejora futura: captura en tiempo real con el panel cerrado o sincronización entre máquinas si se necesita.

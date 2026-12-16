# ADR-001: Extensión OpenChamber ligera para el banco personal de skills

- **Fecha:** 2026-12-16
- **Estado:** Aceptado
- **Contexto:** `opencode-skills` (banco personal + `skillctl` + `skill-server` + materialización por copias/junction)

## Contexto

El banco actual mantiene 76 skills curadas, paquetes por tipo de proyecto, catálogo de licencias/créditos y estimación de tokens. Sin embargo, el runtime propio (`scripts/skill-server.mjs`, `web/index.html`, plugin `skill-server.ts`, materialización por copias + junction padre y limpieza de caché de OpenCode) duplica funciones que OpenCode V2 y OpenChamber ya ofrecen de forma nativa:

- OpenCode V2 descubre skills en `.opencode/skills`, `~/.config/opencode/skills`, `.claude/skills`, `.agents/skills` y en el array `skills` de la configuración (incluye catálogos HTTP).
- OpenCode V2 recarga configuración/skills en caliente sin reiniciar.
- OpenCode V2 permite filtrar skills con permisos `skill` (`allow`/`ask`/`deny`) por proyecto/agente.
- OpenChamber gestiona skills en Settings → Skills, ofrece selector `$` en el chat y un Skills Catalog desde repos Git.

El objetivo del usuario es un banco personal por persona, con activación/desactivación por proyecto para ahorrar tokens, donde las skills activas puedan invocarse automáticamente y las inactivas no cuesten tokens y solo se carguen bajo demanda.

## Decisión

Adoptar la **arquitectura ligera**: una extensión de OpenChamber como interfaz y generador de configuración nativa, sin servidor HTTP propio, sin token, sin puerto, sin copias materializadas ni junctions.

1. **Banco único configurable por usuario.** La ruta del banco se guarda en `host.storage` de la extensión (por defecto `~/Documents/opencode-skills`). El banco sigue siendo la fuente de verdad (`skills/`, `packages.json`, `catalog.json`).
2. **Configuración nativa por proyecto.** La extensión escribe en el proyecto actual la configuración de OpenCode V2:
   - `skills: ["<bankPath>/skills"]`
   - `permissions`: `{ action: "skill", resource: "*", effect: "deny" }` y una regla `allow` por cada skill activa.
   Se preservan las claves ajenas del archivo y solo se gestionan las reglas `skill` y la entrada del banco en `skills`.
3. **Activas vs. inactivas.**
   - Activas: OpenCode las anuncia al modelo (solo `name + description` por sesión) y el modelo puede cargarlas automáticamente.
   - Inactivas: `deny` las oculta al modelo y no consumen tokens de sesión.
4. **Invocación bajo demanda.** Al no existir en OpenCode V2 un `deny` que permita carga explícita por proyecto, la extensión incluye una acción **Invocar** que lee el `SKILL.md` del banco y coloca las instrucciones en el composer del chat mediante `host.compose(...)`. El usuario decide enviarlas.
5. **Mantenimiento del banco por CLI.** `validate.mjs`, `est_tokens.mjs` y la actualización upstream siguen siendo scripts del repo; la extensión no ejecuta procesos ni Git en la fase 1.

## Resultados del spike (2026-12-16)

Validado en proyecto temporal con OpenCode `v2.4.6` y banco de prueba con dos skills (`alpha`, `beta`):

- Con `skills: ["<bank>/skills"]` y permisos `deny *` + `allow alpha`, el modelo solo recibió `alpha`; `beta` quedó oculta.
- `@beta` explícito fue rechazado ("no hay una skill llamada beta disponible"), confirmando que `deny` impide también la invocación explícita.
- Tras editar la configuración para permitir `beta`, una nueva ejecución mostró `alpha` y `beta` sin reiniciar el servicio (recarga en vivo).
- La skill activa `alpha` se cargó automáticamente al pedirlo y devolvió el token de su cuerpo (`ALPHA_BODY_LOADED`).
- `@openchamber/sdk` más reciente disponible: `2.10.2`.

## Consecuencias

### Positivas
- Se elimina el servidor HTTP autostart, el dashboard duplicado, las copias materializadas y los junctions.
- Sin duplicación de archivos por proyecto: el banco es fuente única.
- La extensión puede publicarse para que cada usuario configure su propio banco y sus propias activaciones por proyecto.
- El ahorro de tokens es verificable: skills inactivas no aparecen en la lista anunciada al modelo.

### Limitaciones y compromisos
- Los patrones de `filesystem` de la extensión son estáticos en el manifiesto; el MVP admite bancos en `~/Documents/opencode-skills/**` y `~/opencode-skills/**`. Otras rutas requerirían ajustar el manifiesto o añadir un servicio local.
- La extensión necesita permisos `files` y `filesystem` (banco).
- La acción Invocar coloca el texto en el composer; no envía automáticamente para evitar consumo accidental.
- La edición de `.opencode/opencode.json(c)` debe ser idempotente y preservar claves ajenas; el MVP reemplaza las reglas `skill` existentes del proyecto.
- La limpieza del runtime anterior se hará después de instalar y validar la extensión en OpenChamber y migrar un proyecto de prueba.

## Plan de migración

1. Instalar `extension/` desde Settings → Extensions en OpenChamber y aprobar permisos.
2. Probar en un proyecto temporal: configurar banco, activar/desactivar, verificar lista de skills y tokens.
3. Migrar un proyecto real pequeño y comparar consumo/lista de skills.
4. Retirar `scripts/skill-server.mjs`, `web/index.html`, plugin `~/.config/opencode/plugins/skill-server.ts`, materialización/junctions y comandos `/skill-*` obsoletos; reducir `skillctl` a mantenimiento del banco.

## Estado de implementación

La extensión vive en su propio repositorio (`openchamber-skills-bank`), separada del banco privado de skills (`opencode-skills`).

- `package.json` con manifiesto OpenChamber (`skills-bank`, panel + página, capability `files`, filesystem patterns del banco).
- Código modular: `src/main.js` (UI/estado), `src/bank.js` (lectura del banco), `src/config.js` (merge JSONC + reglas nativas) y bundle `panel/main.js` generado con esbuild.
- UI B+ (dashboard de gestión): KPIs de activas/tokens/ahorro/paquetes, filtros por estado y categoría, orden, paquetes con cobertura, acciones masivas, detalle con vista previa de `SKILL.md`, ayuda “¿Cómo funciona?”, persistencia de filtros/selección y diseño responsive.
- Pruebas unitarias de configuración JSONC y lectura de banco (`npm test`).
- Verificado: build, sintaxis, tests (6/6), patrones de filesystem y capabilities reconocidos por `@openchamber/sdk`. Pendiente: instalar la carpeta del nuevo repo en OpenChamber, aprobar permisos y probar la UI real.

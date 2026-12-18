# ADR-001: Extensión OpenChamber ligera para el banco personal de skills

- **Fecha:** 2026-12-16
- **Estado:** Aceptado
- **Contexto:** `opencode-skills` (banco personal + `skillctl` + `skill-server` + materialización por copias/junction)

[English](../../en/decisions/ADR-001-extension-openchamber-bank.md) · **Español**

## Contexto

El banco anterior mantenía skills curadas, paquetes por tipo de proyecto, catálogo de licencias/créditos y estimación de tokens. Sin embargo, su runtime propio (`scripts/skill-server.mjs`, `web/index.html`, plugin `skill-server.ts`, materialización por copias + junction padre y limpieza de caché de OpenCode) duplicaba funciones que OpenCode V2 y OpenChamber ya ofrecen de forma nativa:

- OpenCode V2 descubre skills en `.opencode/skills`, `~/.config/opencode/skills`, `.claude/skills`, `.agents/skills` y en el array `skills` de la configuración (incluye catálogos HTTP).
- OpenCode V2 recarga configuración/skills en caliente sin reiniciar.
- OpenCode V2 permite filtrar skills con permisos `skill` (`allow`/`ask`/`deny`) por proyecto/agente.
- OpenChamber gestiona skills en Configuración → Habilidades, ofrece selector `$` en el chat y un Skills Catalog desde repos Git.

El objetivo del usuario es un banco personal por persona, con activación/desactivación por proyecto para ahorrar tokens, donde las skills activas puedan invocarse automáticamente y las inactivas no cuesten tokens y solo se carguen bajo demanda.

## Decisión

Adoptar la **arquitectura ligera**: una extensión de OpenChamber como interfaz y generador de configuración nativa, sin servidor HTTP propio de skills, sin token, sin puerto, sin copias materializadas ni junctions.

1. **Banco único configurable por usuario.** La ruta del banco se guarda en `host.storage` de la extensión (por defecto `~/Documents/opencode-skills`). El banco sigue siendo la fuente de verdad (`skills/`, `packages.json`, `catalog.json`).
2. **Configuración nativa por proyecto.** La extensión escribe en el proyecto actual la configuración de OpenCode V2:
   - `skills: ["<bankPath>/skills"]`
   - `policies`: entradas explícitas `{ "action": "skill.use", "resource": "<id>", "effect": "allow" | "deny" }` por ID de skill gestionada (OpenCode `>=2.2.3`). La extensión migra reglas antiguas de skills en `permissions` / `experimental.policies` al guardar.
   Se preservan las claves ajenas del archivo y solo se gestionan las policies `skill.use` y la entrada del banco en `skills`.
3. **Activas vs. inactivas.**
   - Activas: OpenCode las anuncia al modelo (solo `name + description` por sesión) y el modelo puede cargarlas automáticamente.
   - Inactivas: `deny` las oculta al modelo y no consumen tokens de sesión.
4. **Invocación bajo demanda.** Al no existir en OpenCode V2 un `deny` que permita carga explícita por proyecto, la extensión incluye una acción **Invocar** que lee el `SKILL.md` del banco y coloca las instrucciones en el composer del chat mediante `host.compose(...)`. El usuario decide enviarlas.
5. **Mantenimiento del banco por CLI.** La validación del banco, la estimación de tokens y la actualización upstream siguen siendo scripts del repo; la extensión no ejecuta procesos ni Git.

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
- El ahorro de tokens es verificable: las skills inactivas no aparecen en la lista anunciada al modelo.

### Limitaciones y compromisos
- Los patrones de `filesystem` de la extensión son estáticos en el manifiesto; los bancos admitidos son `~/Documents/opencode-skills/**` y `~/opencode-skills/**`. Otras rutas requieren ajustar el manifiesto o ampliar el servicio local.
- La extensión necesita permisos `files`, `filesystem` y (para detección/uso/importación) permisos de servicio local y plugin.
- La acción Invocar solo coloca texto en el composer; no envía automáticamente para evitar consumo accidental.
- La edición de `.opencode/opencode.json(c)` debe ser idempotente y preservar claves/comentarios ajenos.

## Plan de migración

1. Instalar la extensión desde Configuración → Extensiones en OpenChamber y aprobar permisos.
2. Probar en un proyecto temporal: configurar banco, activar/desactivar, verificar lista de skills y tokens.
3. Migrar un proyecto real pequeño y comparar consumo/lista de skills.
4. Retirar el runtime anterior (`scripts/skill-server.mjs`, `web/index.html`, plugin `~/.config/opencode/plugins/skill-server.ts`, materialización/junctions y comandos `/skill-*` obsoletos) cuando ya no sea necesario; reducir `skillctl` a mantenimiento del banco.

## Estado de implementación (v0.7.0)

La extensión vive en su propio repositorio (`openchamber-skills-bank`), separada del banco privado de skills (`opencode-skills`).

- `package.json` con manifiesto OpenChamber (`skills-bank`, panel + página, capability `files`, patrones de filesystem del banco, servicio local empaquetado y plugin de OpenCode).
- Código por capas bajo `src/` (`domain`, `application`, `infrastructure`, `ui`, composition root `main.js`), bundle `panel/main.js`, bundle `service/bundle.mjs` y `plugin/index.js`.
- Interfaz bilingüe (español/inglés), layouts compacto y expandido, descubrimiento de proyecto con consentimiento, importación copiar/mover con verificación SHA-256 y backups, analítica/backfill de uso, pruebas (34/34) y documentación bilingüe.
- Validado con OpenChamber `2.10.2` / OpenCode `2.6.4`; se distribuye desde el repositorio Git sin paso de compilación. Las policies usan entradas canónicas `skill.use` para que OpenCode y OpenChamber apliquen y muestren correctamente el estado activo.

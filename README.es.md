# OpenChamber Skills Bank

[English](README.md) · **Español**

Extensión de OpenChamber para gestionar un banco personal de skills por proyecto usando la configuración nativa de OpenCode V2: rutas en `skills` y `policies` (`skill.use` allow/deny por ID), sin servidor propio de skills ni copias materializadas o junctions. Un servicio local solo en loopback gestiona la importación, el backfill de historial y el descubrimiento de junctions.

- Repositorio: <https://github.com/Alpusa/openchamber-skills-bank>
- Instalar en OpenChamber: [Instalar Skills Bank](openchamber://extensions/install?url=https%3A%2F%2Fgithub.com%2FAlpusa%2Fopenchamber-skills-bank) · o pega la URL del repositorio en **Configuración → Extensiones → Añadir**
- Versión: `0.9.1` · Licencia MIT
- Probado con OpenChamber `2.10.2` y OpenCode `2.6.4` (requiere OpenCode `>=2.2.3` para `skill.use` policies)

## Qué hace

- Detecta el **proyecto actual** desde el contexto de OpenChamber y muestra la configuración de ese proyecto.
- **Modo compacto** (panel del rail / móvil): resumen de tokens, pestañas `Skills`, `Paquetes`, `Proyecto` y `Uso`, y detalle de skill a pantalla completa.
- **Modo expandido** (página completa): layout de 3 columnas con paquetes, lista y detalle, más vistas `Proyecto` y `Uso`.
- Lee un banco local con `skills/*/SKILL.md`, `packages.json` y `catalog.json`.
- KPIs: skills activas, tokens estimados por sesión, ahorro estimado frente al banco completo y paquetes.
- Activa/desactiva skills y aplica o suma paquetes escribiendo policies nativas por ID en `.opencode/opencode.json(c)`:
  - añade la ruta del banco a `skills`;
  - escribe `{ "action": "skill.use", "resource": "<id>", "effect": "allow" | "deny" }` para cada skill gestionada;
  - migra reglas antiguas de skills en `permissions` o `experimental.policies` y conserva claves ajenas, comentarios y policies que no sean de skills.
- **Paquetes aplicados con seguimiento**: al aplicar un paquete se registran por proyecto las skills que vincula; **Quitar paquete** desvincula solo las skills añadidas por ese paquete y conserva las que ya estaban activas antes de aplicarlo (y las que siguen vinculadas a otro paquete aplicado). Las tarjetas de paquete muestran una lista desplegable de skills con su estado activo/inactivo, ordenan primero los paquetes aplicados y ocultan las acciones no disponibles.
- **Invocar bajo demanda**: lee `SKILL.md` y coloca sus instrucciones en el cuadro de chat sin enviarlas.
- **Interfaz multiidioma**: español e inglés (selector `Auto` / `Español` / `English` en la barra superior; `Auto` detecta el idioma del navegador). La preferencia se guarda por usuario.

### Activa vs. inactiva

| Estado | Qué hace OpenCode | Coste |
|---|---|---|
| Activa | Anuncia la skill al modelo; puede cargarse automáticamente | `name + description` por sesión |
| Inactiva | La policy `skill.use` con efecto `deny` la oculta al modelo | 0 tokens de sesión |
| Invocar | Carga manual desde el detalle de la skill | Solo al usarla |

## Cruce de skills del proyecto e importación al banco

La extensión escanea `.opencode/skills`, `.claude/skills`, `.agents/skills` y las rutas locales configuradas en el array `skills` de `.opencode/opencode.json(c)`:

- El escaneo usa el **servicio local** para recorrer junctions/symlinks heredados (por ejemplo `.opencode/skills` apuntando a un directorio materializado anterior) que el API de archivos del host bloquea.
- **En banco y proyecto**: se marcan como cubiertas por la versión del banco y se sincronizan como activas por defecto cuando OpenCode las expondría sin regla explícita.
- **Solo en el proyecto (externas)**: aparecen como `Sin gestionar`. No se tocan hasta que el usuario pulsa **Permitir gestión**; el consentimiento se guarda por proyecto.
- **Externas gestionadas**: entran en el conteo de tokens, se pueden activar/desactivar y se pueden dejar de gestionar con **Dejar de gestionar** (quita reglas de permiso, nunca toca archivos de la skill).
- **Guardar en el banco / Importar desde ruta**: copia o mueve una skill externa (carpeta o `SKILL.md`) al banco personal, conserva recursos y archivos de licencia, registra procedencia en `catalog.json` y crea un backup antes de reemplazar una skill existente. Ver [Formato del banco](docs/es/bank-format.md).

## Analítica de uso (`Uso`)

- Mide invocaciones por skill, ranking, tokens estimados (`tokens del cuerpo × invocaciones`), tendencia diaria, mapa de calor día/hora, skills activas sin uso e inactivas con uso manual.
- **Gráficas accionables**: pulsa una fila del ranking para abrir el detalle; pulsa una celda del heatmap para filtrar por día y hora; pulsa un día de la tendencia para filtrar por fecha; **Copiar informe** copia un resumen en texto; las sugerencias permiten activar/desactivar skills directamente.
- Las **invocaciones manuales** (botón Invocar) se registran siempre.
- Las **cargas automáticas** del modelo se registran con el plugin incluido (`plugin/index.js`, permiso «Añadir un plugin a OpenCode»): observa la herramienta `skill` y añade una línea a `~/.opencode-skills-bank/usage/events-plugin.jsonl`.
- Privacidad: solo metadatos locales (timestamp, proyecto, sesión, ID de skill, origen). Nunca prompts ni contenido de conversaciones. Los eventos nuevos se conservan 90 días; el backfill histórico importado se conserva y puede consultarse con rangos de hasta 365 días. **Borrar historial** elimina los registros locales de uso.

### Importar historial anterior

En la pestaña **Uso**, **Importar historial** lee la base local de OpenCode (sesiones V1 y V2) mediante el servicio local incluido en la extensión y genera eventos para las skills del banco actual. Requiere el permiso **Ejecutar un servicio local**.

El mismo importador está disponible por CLI:

```bash
npm run backfill                   # importa solo skills del banco actual
npm run backfill -- --dry-run      # muestra el resumen sin escribir
npm run backfill -- --all-skills   # incluye cualquier skill histórica
npm run backfill -- --lang en      # salida/ayuda de CLI en inglés
```

- Salida: `~/.opencode-skills-bank/usage/events-backfill.jsonl` (se lee y borra junto con el resto del historial de uso).
- Cada llamada histórica a la herramienta `skill` aporta timestamp, proyecto, sesión, `callId`, `skillId` y origen `auto`; nunca se copian prompts ni contenido.
- Se deduplica por `callId` frente a los eventos del plugin, así que puede ejecutarse de nuevo sin duplicar registros.

## Instalación

Requisitos: OpenChamber `>=2.10.2` y OpenCode `>=2.2.3` (probado en `2.6.4`).

1. Ten una carpeta local para el banco con un directorio `skills/` (por ejemplo `~/Documents/opencode-skills/skills`). `packages.json` y `catalog.json` son opcionales y pueden añadirse después.
2. En OpenChamber abre **Configuración → Extensiones → Añadir**.
3. Pega la URL del repositorio o la ruta absoluta de una copia local:
   - `https://github.com/Alpusa/openchamber-skills-bank`
   - `C:\Users\<usuario>\Documents\openchamber-skills-bank`
4. Aprueba los permisos solicitados:
   - leer/escribir archivos del proyecto abierto (`files`);
   - leer el banco en `~/Documents/opencode-skills/**` o `~/opencode-skills/**` y el almacén de uso en `~/.opencode-skills-bank/**`;
   - añadir el plugin de OpenCode para registrar uso automático;
   - ejecutar un servicio local (para **Importar historial** y detectar skills del proyecto en junctions/symlinks).
5. Abre el panel **Skills Bank** desde el rail o la página completa.

### Permisos y privacidad

- El historial de uso es **local** en `~/.opencode-skills-bank/usage` (JSONL).
- El plugin y el servicio solo leen/escriben metadatos: ID de skill, hora, proyecto, sesión y origen. Nunca prompts ni contenido de conversaciones.
- El servicio local escucha solo en `127.0.0.1`, exige el token de servicio de OpenChamber y rechaza todas las peticiones si no hay token configurado; no abre puertos públicos.
- El servicio valida que `bankPath` sea una de las raíces permitidas, que el destino siempre quede en `<banco>/skills/<id>`, que `/finalize-skill-move` exija ID + checksum SHA-256 coincidente de copia y origen, y que `/rollback-skill-import` solo restaure backups dentro de `<banco>/.backups`. El backfill integrado solo escribe `~/.opencode-skills-bank/usage/events-backfill.jsonl`.
- El backfill CLI (`npm run backfill`) requiere Node `>=22.5` por `node:sqlite`; la extensión usa el runtime de OpenChamber.

## Formato del banco

```text
mi-banco/
├─ skills/
│  └─ mi-skill/
│     ├─ SKILL.md       # frontmatter con name + description
│     └─ ...recursos
├─ packages.json        # { "packages": { "nombre": { "description", "skills": [] } } }
└─ catalog.json         # { "skills": { "mi-skill": { "category", "license", "origin", "tip" } } }
```

Rutas de banco permitidas por el manifiesto: `~/Documents/opencode-skills` y `~/opencode-skills`. La ruta seleccionada se guarda en el almacenamiento de la extensión por usuario. Esquema completo y notas legales de respaldo: [Formato del banco](docs/es/bank-format.md).

## Desarrollo

```bash
npm install
npm test
npm run build
npm run validate
```

- Arquitectura por capas (ver [Arquitectura](docs/es/architecture.md)):
  - `src/domain/`: lógica pura (`config.js`, `skills.js`, `usage.js`).
  - `src/application/`: casos de uso (`bank-service.js`, `discovery-service.js`, `project-service.js`, `usage-service.js`, `import-service.js`).
  - `src/infrastructure/`: adaptador de OpenChamber (`openchamber-host.js`).
  - `src/ui/`: render por funcionalidad (`render-overview.js`, `render-packages.js`, `render-skills.js`, `render-project.js`, `render-usage.js`, `import-dialog.js`, `feedback.js`, `shell.js`, `elements.js`, `format.js`, `render-all.js`) y traducciones (`i18n.js`).
  - `src/main.js`: composition root, estado, acciones y eventos.
  - `plugin/index.js` (hook de OpenCode) y `service/main.js` (código fuente del servicio local) como entrypoints separados.
- Artefactos que se instalan: `panel/index.html`, `panel/main.js` (bundle IIFE) y `service/bundle.mjs` (servicio local + `jsonc-parser` empaquetados con esbuild; el runtime no necesita `node_modules`). Ambos bundles están versionados.
- Decisiones: [ADR-001](docs/es/decisions/ADR-001-extension-openchamber-banco-skills.md), [ADR-002](docs/es/decisions/ADR-002-compact-ui-project-discovery-usage.md), [ADR-003](docs/es/decisions/ADR-003-clean-architecture-refactor.md).
- Identidad visual y nota de marcas: [Marca](docs/es/brand.md). Checklist de release: [Publicación](docs/es/publishing.md).

## Límites conocidos

- Las skills inactivas no se pueden cargar con `$`/`@skill-id` nativo; se invocan desde el botón **Invocar**.
- Los tokens por skill son estimados; OpenCode no expone atribución exacta de tokens por skill.
- La extensión reemplaza las policies `skill.use` de los IDs que gestiona; conserva las ajenas y migra las reglas antiguas de skills en `permissions`/`experimental.policies`.
- Las skills que referencian archivos relativos necesitan permiso `external_directory` para la carpeta del banco.
- Los patrones de filesystem son estáticos en el manifiesto; otras rutas de banco requieren ajustar el manifiesto o añadir un servicio local.
- Solo se gestionan las skills del banco y las externas del ámbito del proyecto; las skills globales fuera del banco no aparecen en **Proyecto** y conservan sus propias reglas de OpenCode.
- La interfaz, la CLI y la documentación están disponibles en español e inglés; los mensajes de error del servicio local y las notas legales escritas en `catalog.json` permanecen en español.
- Un `catalog.json` corrupto nunca se sobrescribe: la importación se cancela y se revierte la copia en el banco.

## Publicación

La extensión se distribuye desde este repositorio Git: OpenChamber copia el paquete y lo ejecuta sin compilar, así que `panel/main.js` y `service/bundle.mjs` deben permanecer versionados.

Release actual: [`v0.9.1`](https://github.com/Alpusa/openchamber-skills-bank/releases/tag/v0.9.1). Para publicar una nueva release, sigue la [Guía de publicación](docs/es/publishing.md):

1. `npm ci && npm test && npm run build && npm run validate`
2. Confirma que `panel/main.js` y `service/bundle.mjs` están actualizados y commiteados (`git diff --exit-code -- panel/main.js service/bundle.mjs`).
3. Actualiza la versión en `package.json`, `package-lock.json`, `CHANGELOG.md` y `CHANGELOG.es.md`.
4. Revisa `package.json` (versión, `engines.openchamber`, permisos).
5. Haz commit, crea el tag `vX.Y.Z`, sube `main` y el tag, y crea la release en GitHub. CI también ejecuta el check oficial `bunx openchamber-guest-check .`.
6. Verifica la instalación desde **Configuración → Extensiones → Añadir** con `https://github.com/Alpusa/openchamber-skills-bank`.
7. Opcional: solicita su inclusión en el directorio de OpenChamber escribiendo a `feedback@openchamber.dev` con asunto `OpenChamber extension for the directory` y los campos exactos `Extension name`, `Repository URL`, `Category` (`Agent setup`) y `What it does`.

## Licencia

MIT — ver [LICENSE](LICENSE). Los componentes de terceros incluidos con la extensión están listados en [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). El icono y la marca son originales; ver la nota de marcas en [docs/es/brand.md](docs/es/brand.md).

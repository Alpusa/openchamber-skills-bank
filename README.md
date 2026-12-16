# OpenChamber Skills Bank

Extensión ligera para OpenChamber que convierte un banco personal de skills en un dashboard de gestión por proyecto, usando la configuración nativa de OpenCode V2 (sin servidor, puerto ni copias de skills).

## Qué hace

- Detecta el **proyecto actual** desde el contexto de OpenChamber y muestra la información de ese proyecto.
- **Modo compacto** (panel del rail / móvil): resumen de tokens, pestañas `Skills`, `Paquetes`, `Proyecto` y `Uso`, y detalle a pantalla completa.
- **Modo expandido** (página completa): layout de 3 columnas con paquetes, lista y detalle, más vistas `Proyecto` y `Uso`.
- Lee un banco local con `skills/*/SKILL.md`, `packages.json` y `catalog.json`.
- KPIs: skills activas, tokens estimados por sesión, ahorro frente al banco completo y paquetes.
- Activa/desactiva skills y aplica o suma paquetes escribiendo reglas explícitas por ID en `.opencode/opencode.json(c)`:
  - añade la ruta del banco a `skills`;
  - para cada skill gestionada escribe `allow <id>` (activa) o `deny <id>` (inactiva);
  - conserva el resto de claves, comentarios, permisos ajenos y reglas de skills no gestionadas.
- **Invocar bajo demanda**: lee el `SKILL.md` y coloca sus instrucciones en el cuadro de chat sin enviarlas.

### Activa vs. inactiva

| Estado | Qué pasa en OpenCode | Costo |
|---|---|---|
| Activa | Se anuncia al modelo y puede cargarse automáticamente | `name + description` por sesión |
| Inactiva | Regla `deny <id>`: oculta al modelo | 0 tokens de sesión |
| Invocar | Carga manual desde el detalle de la skill | Solo al usarla |

## Cruce de skills existentes (`Proyecto`)

La extensión escanea `.opencode/skills`, `.claude/skills`, `.agents/skills` y las rutas locales del array `skills` de la configuración:

- El escaneo usa el **servicio local** como apoyo para recorrer junctions/symlinks heredados (por ejemplo `.opencode/skills` apuntando al materializado anterior) que el API de archivos bloquea.
- **En banco y en el proyecto**: las marca como cubiertas por la versión del banco y sincroniza su estado activo cuando OpenCode las expone por defecto (sin reglas explícitas).
- **Solo en el proyecto (externas)**: aparecen como `Sin gestionar`. No se tocan hasta que el usuario pulsa **Permitir gestión**; el consentimiento se guarda por proyecto.
- **Gestionadas**: entran en el conteo de tokens, se pueden activar/desactivar y se puede **Dejar de gestionar** (quita sus reglas de permiso, sin tocar archivos).

## Analítica de uso (`Uso`)

- Mide invocaciones por skill, ranking, tokens estimados (`tokens del cuerpo × invocaciones`), tendencia por días, mapa de calor día/hora, skills activas sin uso e inactivas con uso manual.
- **Gráficas accionables**: tocar una skill del ranking abre su detalle; tocar una celda del heatmap filtra el uso por día y hora; tocar un día de la tendencia filtra por fecha; «Copiar informe» copia el resumen en texto; las sugerencias permiten activar/desactivar skills directamente.
- Las **invocaciones manuales** (botón Invocar) se registran siempre.
- Las **cargas automáticas** del modelo se registran con el plugin incluido (`plugin/index.js`, permiso “Añadir un plugin a OpenCode”): observa la herramienta `skill` y escribe `~/.opencode-skills-bank/usage/events-plugin.jsonl`.
- Privacidad: solo metadatos locales (timestamp, proyecto, sesión, ID de skill, origen). Nunca prompts ni contenido de conversaciones. Retención 90 días y botón **Borrar historial**.

### Importar historial anterior (integrado en la extensión)

En la pestaña **Uso**, el botón **Importar historial** lee la base local de OpenCode (sesiones V1 y V2) mediante el servicio local incluido en la extensión y genera eventos para las skills del banco actual. Requiere aprobar el permiso **Ejecutar un servicio local**.

El mismo importador está disponible por CLI como alternativa:

```bash
npm run backfill                 # importa solo skills del banco actual
npm run backfill -- --dry-run    # muestra resumen sin escribir
npm run backfill -- --all-skills # incluye cualquier skill histórica
```

- Salida: `~/.opencode-skills-bank/usage/events-backfill.jsonl` (se lee y borra junto con el resto del historial).
- Toma de cada llamada histórica a la herramienta `skill`: timestamp, proyecto, sesión, `callId`, `skillId` y origen `auto`; no copia prompts ni contenido.
- Deduplica por `callId` frente a los eventos del plugin, así que puedes ejecutarlo de nuevo sin duplicar.

## Instalación

1. En OpenChamber: **Settings → Extensions → Add**.
2. Pega la ruta de esta carpeta (o una URL Git cuando el repo esté publicado).
3. Aprueba los permisos:
   - leer/escribir archivos del proyecto abierto (`files`);
   - leer el banco en `~/Documents/opencode-skills/**` o `~/opencode-skills/**` y el almacén de uso `~/.opencode-skills-bank/**`;
   - añadir el plugin de OpenCode para registrar uso automático;
   - ejecutar un servicio local (para el botón **Importar historial**).
4. Abre el panel **Skills Bank** en el rail o la página completa.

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

Rutas de banco soportadas por el manifiesto: `~/Documents/opencode-skills` y `~/opencode-skills`. La ruta se guarda en el almacenamiento de la extensión por usuario.

## Desarrollo

```bash
npm install
npm test
npm run build
```

- Arquitectura por capas (ver `docs/architecture.md`):
  - `src/domain/`: lógica pura (`config.js`, `skills.js`, `usage.js`).
  - `src/application/`: casos de uso (`bank-service.js`, `discovery-service.js`, `project-service.js`, `usage-service.js`).
  - `src/infrastructure/`: adaptador de OpenChamber (`openchamber-host.js`).
  - `src/ui/`: render por funcionalidad (`render-overview.js`, `render-packages.js`, `render-skills.js`, `render-project.js`, `render-usage.js`, `feedback.js`, `shell.js`, `elements.js`, `format.js`, `render-all.js`).
  - `src/main.js`: composition root, estado, acciones y eventos.
  - `plugin/index.js` (hook de OpenCode) y `service/main.js` (backfill) como entrypoints separados.
- Salida que se instala: `panel/index.html` y `panel/main.js` (bundle IIFE generado por esbuild).
- Decisiones: `docs/decisions/ADR-001-...` y `ADR-002-...`.

## Límites conocidos

- Las skills inactivas no se pueden cargar con `$`/`@skill-id` nativo; se invocan desde el botón **Invocar**.
- Los tokens de uso son estimados; OpenCode no expone atribución exacta de tokens por skill.
- La extensión reemplaza las reglas `skill` de los IDs que gestiona; conserva las de IDs ajenos.
- Para skills que referencian archivos relativos, el agente necesita permiso para leer la carpeta del banco (`external_directory`).
- Los patrones de filesystem son estáticos en el manifiesto; otras rutas de banco requieren ajustar el manifiesto o añadir un servicio local.

## Licencia

MIT — ver [LICENSE](LICENSE).

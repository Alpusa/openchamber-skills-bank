# OpenChamber Skills Bank

Extensión ligera para OpenChamber que convierte un banco personal de skills en un dashboard de gestión por proyecto, usando la configuración nativa de OpenCode V2 (sin servidor, puerto, token, junctions ni copias de skills).

## Qué hace

- Lee un banco local con `skills/*/SKILL.md`, `packages.json` y `catalog.json`.
- Muestra KPIs: skills activas, tokens estimados por sesión, ahorro frente al banco completo y paquetes.
- Filtra por estado, categoría, texto y orden (nombre, tokens o activas primero).
- Permite activar/desactivar skills y aplicar o sumar paquetes por proyecto.
- Escribe la configuración nativa del proyecto (`.opencode/opencode.json(c)`):
  - añade la ruta del banco a `skills`;
  - gestiona las reglas `skill` (`deny *` + `allow` por skill activa);
  - conserva el resto de claves, comentarios y permisos ajenos.
- **Invocar bajo demanda**: lee el `SKILL.md` y coloca sus instrucciones en el cuadro de chat sin enviarlas.

### Activa vs. inactiva

| Estado | Qué pasa en OpenCode | Costo |
|---|---|---|
| Activa | Se anuncia al modelo y puede cargarse automáticamente | `name + description` por sesión |
| Inactiva | `deny`: oculta al modelo | 0 tokens de sesión |
| Invocar | Carga manual desde el detalle de la skill | Solo al usarla |

## Instalación

1. En OpenChamber: **Settings → Extensions → Add**.
2. Pega la ruta de esta carpeta (o una URL Git cuando el repo esté publicado).
3. Aprueba los permisos:
   - leer/escribir archivos del proyecto abierto (`files`);
   - leer el banco en `~/Documents/opencode-skills/**` o `~/opencode-skills/**`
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

- Fuente: `src/main.js` (UI/estado), `src/bank.js` (lectura del banco), `src/config.js` (JSONC + reglas nativas).
- Salida que se instala: `panel/index.html` y `panel/main.js` (bundle IIFE generado por esbuild).
- Sin dependencias en tiempo de ejecución fuera de OpenChamber y del bundle.

## Límites conocidos

- Las skills inactivas no se pueden cargar con `$`/`@skill-id` nativo; se invocan desde el botón **Invocar**.
- La extensión reemplaza las reglas `skill` del proyecto; conserva las demás.
- Para skills que referencian archivos relativos, el agente necesita permiso para leer la carpeta del banco (`external_directory`).
- Los patrones de filesystem son estáticos en el manifiesto; otras rutas de banco requieren ajustar el manifiesto o añadir un servicio local.

## Licencia

MIT — ver [LICENSE](LICENSE).

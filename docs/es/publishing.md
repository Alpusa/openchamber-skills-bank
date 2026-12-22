# Publicar Skills Bank como extensión de OpenChamber

[English](../en/publishing.md) · **Español**

Este checklist describe cómo validar, etiquetar y publicar la extensión desde su repositorio Git y cómo instalarla en OpenChamber.

## Modelo de distribución

OpenChamber instala la extensión desde un repositorio Git o una carpeta local. Copia el paquete y lo ejecuta **sin paso de compilación**, así que los artefactos construidos deben estar versionados:

- `panel/index.html` + `panel/main.js` (bundle IIFE de la UI del panel).
- `service/bundle.mjs` (servicio local + `jsonc-parser`, empaquetados con esbuild).
- `plugin/index.js` (plugin de OpenCode para registrar uso automático).
- `icon.svg` (glifo transparente del manifiesto).

Requisitos en `package.json`: manifiesto `id: skills-bank`, `apiVersion: 1`, `engines.openchamber: >=2.10.2`, `@openchamber/sdk` fijado en `2.10.2`, capability `files`, patrones de filesystem para las rutas de banco permitidas y el almacén de uso, entrada de servicio local y entrada de plugin de OpenCode. Se requiere OpenCode `>=2.2.3` para `skill.use` policies (probado en `2.6.4`).

## 1. Validación previa al release

```bash
npm ci
npm test
npm run build
npm run validate
git diff --exit-code -- panel/main.js service/bundle.mjs
# Check oficial de OpenChamber (se ejecuta en CI con Bun):
bunx openchamber-guest-check .
```

- `npm test`: 38 pruebas de reglas de dominio, aplicar/quitar paquetes, policies canónicas/migradas, JSONC, descubrimiento, agregación de uso, importación/move/rollback, seguridad del servicio HTTP y paridad i18n.
- `npm run build`: regenera ambos bundles versionados; CI falla si difieren después del build.
- `npm run validate`: parsea `package.json` con `@openchamber/sdk/schemas` (`parseManifestJson`) y ejecuta comprobaciones locales de empaquetado equivalentes a `openchamber-guest-check` (existen icono, panel, servicio y plugin declarados, el panel carga un `.js` construido y el bundle del servicio no importa `@openchamber/sdk` y lee `OPENCHAMBER_SERVICE_PORT`). CI también ejecuta el check oficial `bunx openchamber-guest-check .`.
- Licencia: el proyecto es MIT (`LICENSE`); los componentes de terceros empaquetados están listados en `THIRD_PARTY_NOTICES.md`.
- Confirma que `git status` está limpio salvo los cambios intencionales del release.

## 2. Versión y changelog

1. Incrementa `version` en `package.json` y `package-lock.json` (ambas apariciones raíz).
2. Actualiza `CHANGELOG.md` y `CHANGELOG.es.md` bajo el mismo encabezado de versión.
3. Revisa la documentación de usuario en ambos idiomas: `README.md`, `README.es.md`, `docs/en/**`, `docs/es/**`.

Release actual: `0.9.0`.

## 3. Commit y tag

Los comandos siguientes usan la release actual `v0.9.0` como ejemplo; sustituye `v0.9.0` por la nueva versión.

```bash
git add -A
git commit -m "release: v0.9.0"
git tag -a v0.9.0 -m "Skills Bank v0.9.0"
git push origin main
git push origin v0.9.0
```

No crees el tag ni hagas push hasta que pasen todos los checks y se haya revisado el diff.

## 4. Release en GitHub

1. El repositorio es público. La visibilidad pública es necesaria para el listado en el directorio y la instalación anónima por URL; los repositorios privados también se pueden instalar por SSH o con la cuenta Git del usuario.
2. Crea una GitHub Release para el tag (release actual: `v0.9.0`).
3. Resume las novedades (bilingüe si es posible) y enlaza `README.md` / `README.es.md` y `CHANGELOG.md` / `CHANGELOG.es.md`.
4. No hace falta adjuntar artefactos de build: OpenChamber lee el repositorio directamente.
5. Listado en el directorio (opcional): escribe a `feedback@openchamber.dev` con asunto `OpenChamber extension for the directory` y los campos `Extension name`, `Repository URL`, `Category` (para esta extensión: `Agent setup`) y `What it does`.

## 5. Instalación en OpenChamber

1. Abre **Configuración → Extensiones → Añadir**.
2. Introduce `https://github.com/Alpusa/openchamber-skills-bank` o la ruta local absoluta.
3. Aprueba permisos:
   - `files`: leer/escribir archivos del proyecto (`.opencode/opencode.json(c)`, donde se escriben `policies` `skill.use`).
   - `filesystem`: `~/Documents/opencode-skills/**`, `~/opencode-skills/**`, `~/.opencode-skills-bank/**`.
   - `opencodePlugin`: añadir el plugin de OpenCode para registrar uso automático.
   - servicio local: para **Importar historial** y detección de skills en junctions/symlinks.
4. Abre **Skills Bank** desde el rail o la página completa.
5. Recarga la extensión tras actualizar archivos fuente si OpenChamber no lo hace automáticamente.

## 6. Smoke test posterior al release

- El panel abre en layout compacto y expandido; el selector de idioma cambia `Español` / `English` y persiste.
- Se puede configurar la ruta a un banco existente con `skills/`, `packages.json` y `catalog.json`.
- Activar/desactivar una skill actualiza `.opencode/opencode.json(c)` con reglas `allow`/`deny` por ID y preserva claves/comentarios ajenos.
- La pestaña Proyecto lista skills externas/cruzadas y las acciones de consentimiento funcionan.
- La vista previa de importación funciona; copiar deja el origen intacto; mover elimina el origen solo tras registrar el catálogo; el backup aparece en `.backups` al reemplazar.
- La pestaña Uso carga eventos locales, **Importar historial** funciona con permiso de servicio y **Invocar** manual añade un evento.
- Ejecuta `npm run backfill -- --dry-run` (Node >=22.5) como comprobación de la CLI.

## 7. Checklist de privacidad y seguridad

- No se escriben prompts, contenido de conversaciones ni credenciales en `~/.opencode-skills-bank/usage`.
- El servicio local escucha solo en `127.0.0.1` y exige el token de servicio de OpenChamber.
- El servicio valida raíces de banco permitidas, directorios de proyecto absolutos, IDs destino y checksums SHA-256 antes de borrar un origen.
- `catalog.json` nunca se sobrescribe si está corrupto.
- Los documentos de este repositorio no contienen claves privadas, tokens ni datos personales del banco.

## 8. Rollback

- Instala un tag/commit anterior desde **Configuración → Extensiones** si aparece una regresión.
- Los bancos del usuario y `.opencode/opencode.json(c)` no se borran al desinstalar; `.backups/` conserva versiones reemplazadas de skills.
- Para limpiar datos locales de uso, usa **Borrar historial** en la pestaña Uso.

## Límites conocidos en el release

- Las skills inactivas no se pueden invocar nativamente con `$`/`@skill-id`; usa **Invocar**.
- El conteo de tokens es estimado.
- La UI, CLI y documentación son bilingües; los mensajes de error del servicio local y las notas legales de `catalog.json` permanecen en español.
- Los patrones de filesystem del manifiesto son estáticos; otras ubicaciones de banco requieren cambios en el manifiesto o ampliar el servicio local.

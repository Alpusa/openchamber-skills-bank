# Changelog

[English](CHANGELOG.md) · **Español**

Todos los cambios relevantes del proyecto se documentan aquí. El formato sigue [Keep a Changelog](https://keepachangelog.com/) y el proyecto usa [Versionado Semántico](https://semver.org/lang/es/).

## [0.9.1] - 2026-12-23

### Corregido
- Los diálogos de confirmación ya no dependen del envío de `<form method="dialog">`, bloqueado dentro del iframe `sandbox="allow-scripts"` de OpenChamber (sin `allow-forms`). Los botones Cancelar/Confirmar usan listeners `click` y `dialog.close()`, y Escape cancela mediante el evento `cancel`, corrigiendo el bloqueo al quitar paquetes y el resto de confirmaciones.

## [0.9.0] - 2026-12-22

### Cambiado
- Tarjetas de paquete rediseñadas para mejorar lectura e interacción: los paquetes aplicados/completos aparecen primero y muestran descripción, contador activas/total, barra de progreso coloreada y estado aplicado.
- Añadida lista desplegable **Ver skills (N)** por paquete con puntos indicadores activo/inactivo e IDs completos de las skills.
- Acciones de paquete reorganizadas en una cuadrícula de dos columnas: **Reemplazar** y **Añadir** para paquetes disponibles, y **Quitar paquete** a ancho completo solo cuando el paquete está aplicado o completo.
- Las acciones no disponibles se ocultan en lugar de mostrarse deshabilitadas: los paquetes aplicados/completos muestran solo **Quitar paquete**, los pendientes muestran **Reemplazar/Añadir**, y las tarjetas sin proyecto abierto o sin skills válidas no muestran acciones.
- Sidebar de paquetes ligeramente más ancha en layout expandido y botones con ajuste responsive.

## [0.8.1] - 2026-12-22

### Corregido
- Los paquetes que ya estaban totalmente activos antes de existir el seguimiento de paquetes aplicados ahora también muestran **Quitar paquete**. Sin una base guardada, la eliminación desactiva solo las skills del paquete y conserva las skills que están activas fuera de ese paquete.

## [0.8.0] - 2026-12-22

### Añadido
- Seguimiento por proyecto de paquetes aplicados: al aplicar un paquete se registran las skills vinculadas y las skills del banco que estaban activas antes de aplicarlo.
- Acción **Quitar paquete** en cada tarjeta de paquete aplicado: desvincula solo las skills añadidas por ese paquete, conserva las que ya estaban activas antes de aplicarlo, mantiene las que siguen vinculadas a otro paquete aplicado y admite Deshacer.
- Helpers de dominio `src/domain/packages.js` con planificación de aplicar/quitar paquetes y estado persistido en el almacenamiento de la extensión (textos y confirmación EN/ES incluidos).
- Pruebas de eliminación de paquetes (conservar base, restaurar replace, paquetes solapados, registros inválidos); la suite pasa a 38 pruebas.

## [0.7.1] - 2026-12-18

### Cambiado
- Manifiesto de OpenChamber alineado con la skill de autoría de extensiones: `engines.openchamber` ahora es `>=2.10.2` y `@openchamber/sdk` queda fijado en `2.10.2` (`package.json` y `package-lock.json`).
- Documentación EN/ES y guía de publicación actualizadas con los requisitos de SDK/engine fijados.
- Sin cambios de comportamiento en runtime respecto a `0.7.0`.

## [0.7.0] - 2026-12-18

### Corregido
- Formato nativo de policies de OpenCode: la extensión ahora escribe entradas canónicas en `policies` con `action: "skill.use"` (OpenCode `>=2.2.3`) en lugar del formato antiguo `permissions` con `action: "skill"`, para que OpenCode y OpenChamber apliquen las reglas allow/deny y el contador de skills activas refleje el estado real. Las reglas antiguas de skills en `permissions` y `experimental.policies` se migran al guardar, conservando reglas no gestionadas y comentarios.
- Importar una skill desde una ruta explícita `<skill>/SKILL.md` ahora la trata como carpeta completa (copia/elimina `references`, `LICENSE`, etc.) en vez de una skill plana que solo copiaba `SKILL.md`.
- El servicio local es fail-closed: rechaza todas las peticiones si `OPENCHAMBER_SERVICE_TOKEN` está vacío.
- El log de uso del plugin ahora aplica la retención documentada de 90 días además de los límites de tamaño/líneas.
- Reimportar una skill conserva campos personalizados y entradas de `credits` existentes en `catalog.json`.
- Si falta la carpeta `skills/` del banco se muestra el estado vacío en vez de un error de carga, con una guía de inicio más clara.
- La documentación en español usa etiquetas de UI en español (`Configuración → Extensiones → Añadir`).

### Añadido
- CI ejecuta el check oficial `bunx openchamber-guest-check .` además de la validación local.
- Pruebas ampliadas a 34: formato canónico/migración de policies, copia/move desde `SKILL.md` de carpeta, servicio fail-closed, banco sin carpeta y preservación de campos del catálogo.
- Documentación actualizada para OpenCode `>=2.2.3` / probado `2.6.4`, policies canónicas `skill.use`, carpeta `skills/` obligatoria y campos exactos del correo al directorio.

## [0.6.1] - 2026-12-17

### Cambiado
- Limpieza de documentación para la release pública oficial: eliminadas frases obsoletas como «cuando sea público», actualizados los pasos de instalación y publicación, añadido `npm run validate`, pasos de versión/changelog y la solicitud opcional de inclusión en el directorio de OpenChamber (`feedback@openchamber.dev`).
- Aclarado en ambos READMEs que solo se gestionan skills del banco y externas del ámbito del proyecto; las skills globales fuera del banco no aparecen en **Proyecto** y conservan sus propias reglas de OpenCode.
- Guías de publicación (EN/ES) actualizadas para reflejar que el repositorio ya es público y usar `v0.6.1` como release actual de ejemplo.
- Sin cambios de runtime ni de API respecto a `0.6.0`.

## [0.6.0] - 2026-12-16

### Añadido
- **Interfaz bilingüe**: español e inglés con selector `Auto` / `Español` / `English` en la barra superior; preferencia guardada por usuario, traducciones estáticas y dinámicas, plurales y formato de fechas/números por idioma.
- **Repositorio bilingüe**: README, changelog, arquitectura, formato del banco, marca, guía de publicación y ADRs en inglés y español.
- **Guía de publicación** con checks previos, validación del manifiesto, pasos de release en GitHub, checklist de instalación/permisos y smoke test posterior.
- Revisión de licencia: licencia MIT del proyecto, enlace de instalación en los README y `THIRD_PARTY_NOTICES.md` con `@openchamber/sdk`, `jsonc-parser` y `yaml` empaquetados.
- Opción CLI `--lang es|en` para la ayuda y salida de `scripts/backfill-usage.mjs`.
- Pulido de la barra superior: altura y estilo consistentes, iconos SVG para ayuda/ruta/recargar, selector de idioma con globo y chevrón, spinner de carga y mejor contraste de botones primarios deshabilitados.
- Pruebas de integración HTTP del servicio (auth, validación de rutas, inspect/import, finalize move, rollback), JSONC, catálogo corrupto, fallo de rename, reglas wildcard y paridad/plurales i18n (29 pruebas en total).

### Cambiado
- Reemplazo de skills más seguro: la copia se verifica en staging antes de tocar la skill actual; la versión anterior se aparta en `.backups` y se restaura si falla el rename final.
- Un `catalog.json` corrupto ya no se sobrescribe: la importación falla, se revierte la copia del banco y se conserva el catálogo original.
- El diálogo de importación bloquea Cancelar, campos, Revisar y cierre con `Escape` mientras hay una inspección o importación en curso.
- Endurecimiento del servicio local: `bankPath` debe pertenecer a las raíces permitidas y existir; los directorios de proyecto deben ser absolutos y existir; el destino siempre queda en `<banco>/skills/<id>`; `/finalize-skill-move` exige ID + checksum SHA-256 coincidente de copia y origen; `/rollback-skill-import` solo restaura backups dentro de `.backups`; `/backfill` solo acepta la base y salida por defecto.
- El servicio local analiza `.opencode/opencode.json(c)` con `jsonc-parser` real (comentarios, comas finales y valores entre comillas incluidos) y se empaqueta en `service/bundle.mjs`.
- Las reglas wildcard (`allow`/`deny` con `*`) se reflejan en el estado activo inicial de las skills conocidas.
- «Desactivar sin uso» ahora considera todas las skills activas sin uso (incluidas externas gestionadas) y su confirmación refleja el mismo alcance.
- CI valida ambos bundles versionados (`panel/main.js` y `service/bundle.mjs`).

## [0.5.0] - 2026-12-16

- Logo original **Capas / Stack** (`icon.svg`) y marca SVG en el panel; nota de marca y trademark en `docs/*/brand.md`.
- Importación atómica: la copia y el catálogo se confirman antes de borrar el origen; rollback con backup si falla `catalog.json`; borrado del origen verificado por checksum.
- El servicio local también escanea rutas locales declaradas en el array `skills` de `.opencode/opencode.json(c)`.
- Validación de rutas relativas sin proyecto abierto; pausa del refresco de uso mientras el diálogo de importación está abierto.
- Retención/rangos de uso: rangos de 180 y 365 días disponibles en la UI para el histórico importado.
- `engines.openchamber` actualizado a `>=2.10.0`; el catálogo guarda `licenseFiles`; resumen colapsable de Proyecto con texto estable.

## [0.4.0] - 2026-12-16

- **Guardar en el banco / Importar desde ruta**: copia o mueve skills externas al banco personal.
- Endpoints del servicio local `/inspect-skill` y `/import-skill` con validación de ID/frontmatter, verificación SHA-256, detección de licencias, copia de recursos/binarios y bloqueo de `move` sobre junctions/symlinks.
- Conflictos de ID: confirmación + backup automático en `.backups/<id>-<timestamp>/`.
- Procedencia y licencia registradas en `catalog.json` (`origin: imported`, `importedFrom`, `importedAt`, `importMode`, `checksum`).
- Documentación completa del formato del banco en `docs/*/bank-format.md`, incluyendo notas legales/de licencias.
- Pruebas de importación (copia, mover, conflicto, reemplazo con backup, ID inválido, skill plana y catálogo).

## [0.3.0] - 2026-12-16

- Arquitectura limpia por capas: `domain/`, `application/`, `infrastructure/`, `ui/` y `main.js` como composition root.
- UI compacta y expandida con pestañas Skills / Paquetes / Proyecto / Uso, detalle con switch y accesibilidad/foco mejorados.
- Reglas de permisos nativas `allow`/`deny` por ID con migración desde `deny *`.
- Detecta skills existentes del proyecto (incluidos junctions/symlinks heredados vía servicio local) y sincroniza su estado activo por defecto.
- Analítica de uso local: ranking, tokens estimados, heatmap, tendencia, filtros por día/hora, gráficas accionables, copia de informe y refresco automático.
- Plugin de OpenCode para registrar cargas automáticas (`execute.before` sobre `skill`) con deduplicación por `callId`.
- Backfill de historial integrado en la extensión (`service/main.js`) y CLI alternativa (`npm run backfill`).
- Confirmaciones con impacto/coste, toasts con Deshacer, estados de paquetes y pulido visual/UX.

## [0.2.0] - 2026-12-16

- Rediseño B+ de 3 columnas, KPIs, filtros, búsqueda y vista previa de `SKILL.md`.
- Separación del repositorio de la extensión respecto al banco privado de skills.

## [0.1.0] - 2026-12-16

- Versión inicial de la extensión ligera sobre OpenCode V2 (`skills` + permisos por proyecto) con panel compacto y página completa.

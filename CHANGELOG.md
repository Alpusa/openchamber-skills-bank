# Changelog

## [0.3.0] - 2026-12-16

- Arquitectura limpia por capas: `domain/`, `application/`, `infrastructure/`, `ui/` y `main.js` como composition root.
- UI compacta y expandida con pestañas Skills / Paquetes / Proyecto / Uso, detalle con switch y accesibilidad/foco mejorados.
- Reglas de permisos nativas `allow`/`deny` por ID con migración desde `deny *`.
- Detecta skills existentes del proyecto (incluidos junctions/symlinks heredados vía servicio local) y sincroniza su estado activo por defecto.
- Analítica de uso local: ranking, tokens estimados, heatmap, tendencia, filtros por día/hora, gráficas accionables, copia de informe y refresco automático.
- Plugin de OpenCode para registrar cargas automáticas (`execute.before` sobre `skill`) con deduplicación por `callId`.
- Backfill de historial integrado en la extensión (`service/main.js`) y CLI alternativa (`npm run backfill`).
- Confirmaciones con impacto/coste, toasts con Deshacer, estados de paquetes y polish visual/UX.

## [0.2.0] - 2026-12-16

- Rediseño B+ de 3 columnas, KPIs, filtros, búsqueda y vista previa de `SKILL.md`.
- Separación del repo de la extensión respecto al banco privado de skills.

## [0.1.0] - 2026-12-16

- Versión inicial de la extensión ligera sobre OpenCode V2 (`skills` + permisos por proyecto) con panel compacto y página completa.

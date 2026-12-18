# Formato del banco de skills

[English](../en/bank-format.md) · **Español**

La extensión espera un banco local con esta estructura. El directorio `skills/` debe existir (puede empezar vacío); `packages.json` y `catalog.json` son opcionales. El banco es la fuente de verdad; la extensión no guarda copias propias de las skills (salvo el respaldo de reemplazos descrito abajo).

```text
mi-banco/
├─ skills/
│  └─ <id>/
│     ├─ SKILL.md              # obligatorio: frontmatter + instrucciones
│     ├─ LICENSE / LICENSE.txt # recomendado si existe en el origen
│     ├─ NOTICE                # opcional: avisos de terceros
│     ├─ references/           # opcional: documentación de apoyo
│     ├─ scripts/              # opcional: scripts ejecutables
│     └─ assets/               # opcional: plantillas, imágenes, fuentes
├─ packages.json               # opcional: paquetes de skills por tipo de proyecto
├─ catalog.json                # opcional pero recomendado: metadatos y procedencia
└─ .backups/                   # generado por la extensión; nunca se carga como skill
```

## `skills/<id>/SKILL.md`

- `<id>` debe cumplir `^[a-z0-9]+(-[a-z0-9]+)*$` (minúsculas, números y guiones; 1–64 caracteres recomendados).
- Frontmatter YAML entre `---`:
  - `name`: nombre visible (recomendado igual al `<id>`).
  - `description`: obligatoria para que el modelo descubra la skill; máximo recomendado 1024 caracteres.
  - `license`: opcional; si existe se conserva y se documenta en el catálogo.
- Cualquier archivo referenciado dentro de la skill se resuelve relativo a la carpeta que contiene `SKILL.md`.
- La extensión copia la carpeta completa en las importaciones: no debe asumirse que solo existe `SKILL.md`.

## `catalog.json`

Mapa de metadatos por ID de skill:

```json
{
  "skills": {
    "mi-skill": {
      "category": "design",
      "origin": "public",
      "license": "MIT",
      "credits": {
        "source": "owner/repo",
        "note": "MIT (LICENSE incluida)"
      },
      "tip": "Cuándo encenderla"
    }
  }
}
```

Campos que usa la extensión:

| Campo | Uso |
|---|---|
| `category` | Filtro/agrupación; si falta se usa `otros`. |
| `origin` | Origen: `own`, `public`, `anthropic`, `unverified`, `imported`, etc. |
| `license` | Licencia detectada o `unverified`. |
| `credits.source` / `credits.note` | Atribución y notas de procedencia. |
| `tip` | Consejo mostrado en el detalle. |

Campos añadidos por **Importar al banco** (sin borrar los anteriores):

| Campo | Significado |
|---|---|
| `origin` | Se fija en `imported` para skills importadas. |
| `license` | `license` del frontmatter, o `ver archivo de licencia incluido (…)`, o `unverified`. |
| `credits.source` | Ruta original desde la que se copió/movió. |
| `credits.note` | Fecha, modo (`copiada`/`movida`), licencia detectada y aviso de verificar términos antes de redistribuir. |
| `importedFrom` | Ruta original de la skill. |
| `importedAt` | Fecha ISO de importación. |
| `importMode` | `copy` o `move`. |
| `checksum` | SHA-256 del árbol de archivos copiados (integridad). |
| `licenseFiles` | Archivos de licencia/aviso detectados en la raíz de la skill (p. ej. `LICENSE`, `NOTICE`). |

La extensión actualiza `catalog.json` conservando el resto de IDs, claves y campos personalizados existentes en la entrada de la skill importada (incluidos campos extra de `credits`); solo actualiza los campos listados arriba. Si el archivo existe pero no es un JSONC válido (o su campo `skills` no es un objeto), la importación se cancela, se revierte la copia en el banco y no se sobrescribe el catálogo.

## `packages.json`

```json
{
  "packages": {
    "flutter-base": {
      "description": "Base para proyectos Flutter",
      "skills": ["flutter-architecture-standard", "code-review-and-quality"]
    }
  }
}
```

Los paquetes son agrupaciones para activar varias skills de una vez; los IDs inexistentes se ignoran.

## Rutas del banco

El manifiesto de la extensión permite leer el banco en:

- `~/Documents/opencode-skills`
- `~/opencode-skills`

La ruta elegida se guarda en el almacenamiento de la extensión por usuario. El almacén de uso es independiente: `~/.opencode-skills-bank/usage/`.

## Importar skills externas al banco

Desde **Proyecto** se puede importar una skill detectada fuera del banco o una ruta concreta (carpeta o `SKILL.md`/`.md` plano):

1. **Revisar**: muestra ID destino, origen, destino, cantidad de archivos, tamaño, licencia detectada y archivos de licencia.
2. **Solo copiar** (por defecto): copia el árbol completo y verifica su SHA-256; el origen queda intacto.
3. **Mover y quitar**: copia, verifica integridad, actualiza `catalog.json` y solo entonces elimina el origen tras comprobar que sigue teniendo el mismo checksum. Si falla el catálogo, se revierte la copia (restaurando el backup si lo había) y no se borra el origen. Se rechaza si el origen es un enlace/junction o si no se puede verificar la ruta real.
4. Si el ID ya existe en el banco: se pide confirmación y la versión anterior se mueve a `.backups/<id>-<timestamp>/` antes de reemplazar.
5. La importación se registra en `catalog.json`; `.backups/` queda fuera de `skills/` y nunca se anuncia a OpenCode.

### Respaldo legal y licencias

- La copia completa incluye `LICENSE`, `LICENSE.txt`, `NOTICE` y avisos de terceros si estaban en la carpeta original.
- La extensión no inventa licencias: si no hay `license` en el frontmatter ni archivo de licencia, el catálogo queda como `unverified`.
- Una copia en el banco es un **respaldo personal/local**; no concede derechos de redistribución. Mantén el banco privado salvo que hayas verificado las licencias de cada skill.
- Antes de reemplazar una skill existente, el backup queda en `.backups/`; revísalo o elimínalo manualmente cuando ya no lo necesites.
- Recomendación: el banco vive en un repositorio Git privado; haz commit antes de importar/reemplazar para tener historial adicional.
- El modo **Mover y quitar** elimina el origen tras verificar la copia; no se puede deshacer desde el panel. Se pide confirmación explícita mostrando origen y destino.

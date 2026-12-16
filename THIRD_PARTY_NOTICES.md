# Third-Party Notices · Avisos de terceros

This document lists third-party software included in the distributed bundles or used to build them. The project itself is licensed under the MIT License; see [`LICENSE`](LICENSE).

Este documento lista el software de terceros incluido en los bundles distribuidos o usado para construirlos. El proyecto se distribuye bajo licencia MIT; ver [`LICENSE`](LICENSE).

## Bundled runtime components · Componentes incluidos en runtime

| Component | Version | License | Copyright |
|---|---|---|---|
| `@openchamber/sdk` | `2.10.2` | MIT | Copyright (c) 2025 Bohdan Triapitsyn |
| `jsonc-parser` | `3.3.1` | MIT | Copyright (c) Microsoft |
| `yaml` | `2.9.1` | ISC | Copyright Eemeli Aro <eemeli@gmail.com> |

- `@openchamber/sdk` and `yaml` are bundled into `panel/main.js`.
- `jsonc-parser` is bundled into `service/bundle.mjs`.

## Build-time only · Solo compilación

| Component | Version | License | Copyright |
|---|---|---|---|
| `esbuild` | `0.28.2` | MIT | Copyright (c) 2020 Evan Wallace |

`esbuild` is a development dependency and is not included in the distributed runtime bundles.

## MIT License text

```text
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## ISC License text (`yaml`)

```text
Permission to use, copy, modify, and/or distribute this software for any purpose
with or without fee is hereby granted, provided that the above copyright notice
and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND
FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS
OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER
TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF
THIS SOFTWARE.
```

## Brand and assets

The Skills Bank name, icon (`icon.svg`) and panel brand mark are original to this project and do not include third-party icons, fonts or images. See the trademark note in [`docs/en/brand.md`](docs/en/brand.md) / [`docs/es/brand.md`](docs/es/brand.md).

El nombre Skills Bank, el icono (`icon.svg`) y la marca del panel son originales de este proyecto y no incluyen iconos, fuentes ni imágenes de terceros. Ver la nota de marcas en [`docs/es/brand.md`](docs/es/brand.md) / [`docs/en/brand.md`](docs/en/brand.md).

# Pictures, sounds and other people's work

| What | Where | From |
| --- | --- | --- |
| The desk with the old computer | `public/art/` | made for this project with an image generator; the rack is a 3D model of our own, rendered in Blender from `art/rack/` |
| The control room for headsets | `src/themes/planets/room/` | put together and lit in Blender from `art/room/`; the furniture, instruments, plants and materials are from [Poly Haven](https://polyhaven.com), [CC0](https://polyhaven.com/license), reworked; `art/room/needs.json` names each |
| The room at home for headsets, with its paintings | `src/themes/aquarium/home/` | made the same way from `art/home/`, [CC0](https://polyhaven.com/license) too; `art/home/needs.json` names each |
| Icons of tasks and marks | `public/icons/`, `public/favicon.svg` | drawn for this project |
| Previews and screenshots | `src/themes/*/preview.webp`, `docs/` | taken from the demo |
| Music and sounds | `src/core/music.ts`, `src/core/boot.ts`, `src/themes/*/music.ts` | written for this project; played by the browser as it goes, there are no recordings |
| Figtree, IBM Plex Mono | npm packages | SIL Open Font License 1.1 |
| Upscaling, `src/scene/upscale.ts` | written again after AMD FidelityFX Super Resolution 1.0 | MIT, see below |
| three.js, React and other libraries | `package.json` | their own licences, mostly MIT |

Models of your own in `config/models/` are not part of the project and are never published with it, see [docs/models.md](docs/models.md).

These are under the licence of the project, unless the table says otherwise.

AMD FidelityFX Super Resolution 1.0:

> Copyright (c) 2021 Advanced Micro Devices, Inc. All rights reserved.
>
> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

Not part of this project, and fetched only while it runs: logos from [Dashboard Icons](https://github.com/homarr-labs/dashboard-icons) and [selfh.st icons](https://github.com/selfhst/icons), and pictures of devices from Ubiquiti.
Names and logos belong to their owners. They are used to say what something is. This project is not affiliated with any of them, nor with Apple, whose computer of 1984 the desk pays homage to.

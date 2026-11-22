/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * What the build produces from this workspace: the one list of outputs, the specifiers every output leaves to the
 * page's import map, and the sources no output may carry. An output is either an entry module of the sources or a
 * re-export of a package:
 *
 *   { file: 'sdk.js', entry: 'src/sdk/index.ts', external: [...the UI library's and the kit's specifiers] }
 *   { file: 'vendor/x.js', reexport: 'x', external: [] }
 *
 * `file` is relative to the output directory, `entry` to this workspace; `external` names the shared specifiers the
 * output imports instead of bundling. A shared specifier that names a `directory` owns the sources in it: a module
 * outside it that reaches into it by a relative path fails the build, because the page would then hold two copies
 * of those sources. A `refused` directory holds sources the page loads from elsewhere: an output that would bundle
 * any of them fails the build, naming it.
 *
 * The page's import map names the SDK by its file, `sdk.js`. The UI library's three entry points and the admin UI kit
 * (`@hryvinskyi/admin-ui`) are the kit's: the page host puts them first in every island page's map, so this workspace
 * builds no copy of either. The shell's entry module (`wizard.js`) leaves all five to the map.
 */
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { kitRoot } from './admin-ui.mjs';

/** The UI library's three entry points. */
export const UI_LIBRARY = ['preact', 'preact/hooks', 'preact/jsx-runtime'];

/** The admin UI kit's bare specifier. */
export const KIT = '@hryvinskyi/admin-ui';

/** The SDK's bare specifier. */
export const SDK = '@hryvinskyi/admin-setup-wizard';

/** Every specifier the page's import map resolves for every wizard. */
export const SHARED = [...UI_LIBRARY, KIT, SDK];

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** The sources of the UI library this workspace has installed, and the admin UI kit wherever it is found. */
export const REFUSED = [
    {
        label: 'the UI library',
        directory: dirname(createRequire(resolve(root, 'package.json')).resolve('preact/package.json')),
    },
    { label: 'the admin UI kit', directory: kitRoot() },
];

export default {
    root,
    tsconfig: 'tsconfig.json',
    shared: [
        { specifier: 'preact' },
        { specifier: 'preact/hooks' },
        { specifier: 'preact/jsx-runtime' },
        { specifier: KIT },
        { specifier: SDK, directory: 'src/sdk' },
    ],
    refused: REFUSED,
    outputs: [
        { file: 'sdk.js', entry: 'src/sdk/index.ts', external: [...UI_LIBRARY, KIT] },
        { file: 'wizard.js', entry: 'src/main.tsx', external: SHARED },
    ],
};

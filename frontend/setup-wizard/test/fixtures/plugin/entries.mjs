/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The fixture plug-in's output list for the wizard's build script: one module, every shared specifier left to the
 * page's import map, so the plug-in carries no copy of the UI library or of the SDK.
 */
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SHARED } from '../../../scripts/entries.mjs';

export default {
    root: dirname(fileURLToPath(import.meta.url)),
    tsconfig: 'tsconfig.json',
    shared: SHARED.map((specifier) => ({ specifier })),
    outputs: [{ file: 'wizard-plugin.js', entry: 'src/index.ts', external: SHARED }],
};

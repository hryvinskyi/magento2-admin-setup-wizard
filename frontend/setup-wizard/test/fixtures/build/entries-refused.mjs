/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * An output list the build refuses: its entry imports the UI library without naming it external, so the output
 * would carry a copy of a library the list says the page loads from elsewhere.
 */
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));

export default {
    root,
    shared: [],
    refused: [{
        label: 'the UI library',
        directory: dirname(createRequire(import.meta.url).resolve('preact/package.json')),
    }],
    outputs: [{ file: 'library.js', entry: 'entry-library.js', external: [] }],
};

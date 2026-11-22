/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
// @ts-check

/*
 * Resolves the shared specifiers in every test process the way the page's import map does, for every importer alike:
 *
 * - `@hryvinskyi/admin-ui` is the admin UI kit's built module (scripts/admin-ui.mjs finds it in either layout), as
 *   the page loads it;
 * - `preact`, `preact/hooks` and `preact/jsx-runtime` are this workspace's own copy, whoever imports them — the kit's
 *   module, the sources, the test libraries — so a test process holds one UI library, as a page does, and the kit's
 *   components share the hooks and the context of the code under test.
 *
 * Registered before any test file is loaded (`node --import`); importing it registers the hooks and does nothing else.
 */
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import { kitModule } from '../scripts/admin-ui.mjs';

/** The UI library's three entry points. */
const UI_LIBRARY = new Set(['preact', 'preact/hooks', 'preact/jsx-runtime']);

/** Where a specifier of the UI library is resolved from: this workspace. */
const WORKSPACE_IMPORTER = new URL('../package.json', import.meta.url).href;

const KIT = pathToFileURL(kitModule()).href;

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === '@hryvinskyi/admin-ui') {
            return { url: KIT, format: 'module', shortCircuit: true };
        }
        if (UI_LIBRARY.has(specifier)) {
            return nextResolve(specifier, { ...context, parentURL: WORKSPACE_IMPORTER });
        }

        return nextResolve(specifier, context);
    },
});

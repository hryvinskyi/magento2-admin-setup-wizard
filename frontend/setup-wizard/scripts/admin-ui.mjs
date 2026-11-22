/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
// @ts-check

/*
 * Finds the admin UI kit this module builds on — `hryvinskyi/magento2-admin-ui`, the package that publishes
 * `@hryvinskyi/admin-ui` — in either layout it is found in: checked out beside this module
 * (`app/code/Hryvinskyi/AdminUi`), or installed by Composer (`vendor/hryvinskyi/magento2-admin-ui` in this module's
 * directory or any directory above it, which covers this module installed beside it as well as a project that installs
 * only the kit).
 *
 * From the kit's directory it names the three files this workspace needs: the published type declarations the SDK and
 * the plug-ins type-check against, the built module the page loads (and the tests run), and the manifest that pins the
 * UI library's version.
 */
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** This module's directory: the workspace sits in `frontend/setup-wizard/`. */
export const MODULE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

/** The kit's directory name beside this module when both are checked out under one vendor directory. */
export const KIT_DIRECTORY = 'AdminUi';

/** The kit's directory as Composer installs it, relative to a project root. */
export const KIT_PACKAGE = join('vendor', 'hryvinskyi', 'magento2-admin-ui');

/** The kit's published declarations, inside the kit's directory. */
export const KIT_TYPES = join('frontend', 'admin-ui', 'types', 'index.d.ts');

/** The kit's built module, inside the kit's directory: what the page's import map names `@hryvinskyi/admin-ui`. */
export const KIT_MODULE = join('view', 'adminhtml', 'web', 'js', 'admin-ui', 'kit.js');

/** The kit workspace's manifest, inside the kit's directory: it pins the UI library's version. */
export const KIT_MANIFEST = join('frontend', 'admin-ui', 'package.json');

/**
 * The places the kit may be in, in the order they are tried
 *
 * @param {string} moduleRoot this module's directory
 * @returns {string[]}
 */
export function kitCandidates(moduleRoot) {
    const candidates = [join(dirname(moduleRoot), KIT_DIRECTORY)];
    let directory = moduleRoot;
    while (true) {
        candidates.push(join(directory, KIT_PACKAGE));
        if (dirname(directory) === directory) {
            return candidates;
        }
        directory = dirname(directory);
    }
}

/**
 * The kit's directory; throws, naming every place it looked, when the kit is in neither layout
 *
 * @param {string} [moduleRoot] this module's directory
 * @returns {string}
 */
export function kitRoot(moduleRoot = MODULE_ROOT) {
    const candidates = kitCandidates(moduleRoot);
    const found = candidates.find(function (candidate) {
        return existsSync(join(candidate, KIT_TYPES)) && existsSync(join(candidate, KIT_MODULE));
    });
    if (found === undefined) {
        throw new Error('The admin UI kit (hryvinskyi/magento2-admin-ui) was not found, so the wizard cannot be '
            + 'checked, built against or tested with it. Check it out beside this module as ' + KIT_DIRECTORY
            + ', or install it with Composer. Looked for ' + KIT_TYPES + ' and ' + KIT_MODULE + ' in:\n  '
            + candidates.join('\n  '));
    }

    return found;
}

/**
 * The kit's published declarations
 *
 * @param {string} [moduleRoot]
 * @returns {string}
 */
export function kitTypes(moduleRoot = MODULE_ROOT) {
    return join(kitRoot(moduleRoot), KIT_TYPES);
}

/**
 * The kit's built module
 *
 * @param {string} [moduleRoot]
 * @returns {string}
 */
export function kitModule(moduleRoot = MODULE_ROOT) {
    return join(kitRoot(moduleRoot), KIT_MODULE);
}

/**
 * The kit workspace's manifest
 *
 * @param {string} [moduleRoot]
 * @returns {string}
 */
export function kitManifest(moduleRoot = MODULE_ROOT) {
    return join(kitRoot(moduleRoot), KIT_MANIFEST);
}

/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
// @ts-check

/*
 * The type check, against the admin UI kit wherever it is found (scripts/admin-ui.mjs).
 *
 *   node scripts/check.mjs                 the UI library's version against the kit's, then every project here
 *   node scripts/check.mjs <tsconfig> ...  the projects named
 *
 * This workspace's own projects are checked through a configuration written to a temporary directory, so the kit is
 * found by the same lookup the build, the declarations and the tests use: it extends the project and maps the shared
 * specifiers, every importer alike — `@hryvinskyi/admin-ui` to the kit's published declarations, and the UI library's
 * three entry points to this workspace's own copy, so the kit's declarations and this workspace's code see one UI
 * library. The project's own mappings are kept. The domain sees only the kit's plain data types (its brands and JSON
 * values), never a component: it is checked without the DOM.
 *
 * The fixture plug-in stands for a plug-in of another package, which has none of these scripts: it maps the SDK, the
 * kit and the UI library in its own tsconfig, one candidate location per layout, and is checked exactly as written.
 *
 * The page loads one UI library, the kit's, so this workspace builds and tests against the same version: the check
 * fails when the kit pins another one. Exits non-zero when the kit is in neither layout, the versions differ, or a
 * project does not check clean.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { kitManifest, kitRoot, kitTypes } from './admin-ui.mjs';

const WORKSPACE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TSC = join(WORKSPACE, 'node_modules', 'typescript', 'bin', 'tsc');
const UI_LIBRARY = join(WORKSPACE, 'node_modules', 'preact');

/** Every project of this workspace, in the order they are checked. */
export const PROJECTS = Object.freeze([
    'tsconfig.json',
    'tsconfig.domain.json',
    'tsconfig.scripts.json',
    'test/fixtures/plugin/tsconfig.json',
]);

/** The projects that see only the kit's plain data types. */
const DOMAIN_PROJECTS = Object.freeze(['tsconfig.domain.json']);

/** The projects that map the shared specifiers themselves, checked as written. */
const SELF_MAPPED_PROJECTS = Object.freeze(['test/fixtures/plugin/tsconfig.json']);

/**
 * Whether a project is one of the named ones of this workspace
 *
 * @param {readonly string[]} names
 * @param {string} project an absolute path
 * @returns {boolean}
 */
function isOneOf(names, project) {
    return names.some(function (name) {
        return join(WORKSPACE, name) === project;
    });
}

/** The UI library's three entry points, each mapped to the declarations of this workspace's copy. */
const UI_LIBRARY_PATHS = Object.freeze({
    preact: [join(UI_LIBRARY, 'src', 'index.d.ts')],
    'preact/hooks': [join(UI_LIBRARY, 'hooks', 'src', 'index.d.ts')],
    'preact/jsx-runtime': [join(UI_LIBRARY, 'jsx-runtime', 'src', 'index.d.ts')],
});

/**
 * A parsed JSON object, or an empty one for anything else
 *
 * @param {unknown} value
 * @returns {Record<string, unknown>}
 */
function objectOf(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? { ...value } : {};
}

/**
 * The path mappings a project declares, or inherits through `extends`, with every target made absolute: a target is
 * relative to the configuration that declares it
 *
 * @param {string} project an absolute path
 * @returns {Record<string, string[]>}
 */
export function ownPaths(project) {
    /** @type {unknown} */
    const parsed = JSON.parse(readFileSync(project, 'utf8'));
    const config = objectOf(parsed);
    const options = objectOf(config['compilerOptions']);
    const paths = options['paths'];
    if (paths !== undefined) {
        /** @type {Record<string, string[]>} */
        const absolute = {};
        for (const [specifier, targets] of Object.entries(objectOf(paths))) {
            absolute[specifier] = (Array.isArray(targets) ? targets : [])
                .filter(function (/** @type {unknown} */ target) {
                    return typeof target === 'string';
                })
                .map(function (/** @type {string} */ target) {
                    return isAbsolute(target) ? target : join(dirname(project), target);
                });
        }

        return absolute;
    }
    const parent = config['extends'];

    return typeof parent === 'string' ? ownPaths(resolve(dirname(project), parent)) : {};
}

/**
 * A configuration that extends a project and maps the shared specifiers: the project's own mappings, the UI library's
 * entry points to this workspace's copy, and the kit's specifier to the declarations given. It may be written
 * anywhere: the type packages a project names are this workspace's.
 *
 * @param {string} project an absolute path
 * @param {string} kit the declarations `@hryvinskyi/admin-ui` resolves to
 * @returns {{extends: string, compilerOptions: {paths: Record<string, string[]>, typeRoots: string[]}}}
 */
export function mappedConfig(project, kit) {
    return {
        extends: project,
        compilerOptions: {
            paths: { ...ownPaths(project), ...UI_LIBRARY_PATHS, '@hryvinskyi/admin-ui': [kit] },
            typeRoots: [join(WORKSPACE, 'node_modules', '@types')],
        },
    };
}

/**
 * The declarations the domain sees as the kit: its plain data types alone
 *
 * @param {string} scratch where to write them
 * @returns {string}
 */
function kitDomainTypes(scratch) {
    const domain = join(dirname(kitTypes()), 'domain');
    const file = join(scratch, 'admin-ui-domain.d.ts');
    writeFileSync(file, [
        `export type { Brand } from ${JSON.stringify(join(domain, 'brand.ts'))};`,
        `export type { JsonObject, JsonValue } from ${JSON.stringify(join(domain, 'json.ts'))};`,
        '',
    ].join('\n'));

    return file;
}

/**
 * The configuration a project is checked through: the project itself when it maps the shared specifiers, otherwise
 * one written to the scratch directory that maps them
 *
 * @param {string} project an absolute path
 * @param {string} scratch where to write the configuration
 * @param {number} index keeps each project's configuration apart
 * @returns {string}
 */
function configFor(project, scratch, index) {
    if (isOneOf(SELF_MAPPED_PROJECTS, project)) {
        return project;
    }
    const kit = isOneOf(DOMAIN_PROJECTS, project) ? kitDomainTypes(scratch) : kitTypes();
    const generated = join(scratch, `tsconfig.${index}.json`);
    writeFileSync(generated, JSON.stringify(mappedConfig(project, kit)));

    return generated;
}

/**
 * Checks one project
 *
 * @param {string} project an absolute path
 * @param {string} scratch where to write a configuration
 * @param {number} index keeps each project's configuration apart
 * @returns {boolean} whether it checked clean
 */
function checkProject(project, scratch, index) {
    const config = configFor(project, scratch, index);
    const run = spawnSync(process.execPath, [TSC, '--noEmit', '-p', config], { cwd: WORKSPACE, stdio: 'inherit' });
    process.stdout.write(`${project}: ${run.status === 0 ? 'clean' : 'failed'}\n`);

    return run.status === 0;
}

/**
 * The version a manifest pins the UI library at
 *
 * @param {string} manifest
 * @returns {string}
 */
function uiLibraryVersion(manifest) {
    /** @type {unknown} */
    const parsed = JSON.parse(readFileSync(manifest, 'utf8'));
    const config = objectOf(parsed);
    const pinned = objectOf(config['devDependencies'])['preact'] ?? objectOf(config['dependencies'])['preact'];

    return typeof pinned === 'string' ? pinned : '(none)';
}

/**
 * Whether this workspace pins the UI library at the kit's version
 *
 * @returns {boolean}
 */
function sameUiLibrary() {
    const own = uiLibraryVersion(join(WORKSPACE, 'package.json'));
    const kits = uiLibraryVersion(kitManifest());
    if (own === kits) {
        process.stdout.write(`The UI library is ${own}, as the kit's.\n`);

        return true;
    }
    process.stderr.write(`This workspace pins the UI library (preact) at ${own}, the kit at ${kits} `
        + `(${kitManifest()}); the page loads the kit's, so pin the same version here.\n`);

    return false;
}

/**
 * @param {string[]} named the projects asked for; every project of this workspace when none
 * @returns {number} the exit code
 */
function main(named) {
    try {
        process.stdout.write(`Checking against the kit in ${kitRoot()}\n`);
    } catch (error) {
        process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);

        return 1;
    }
    const all = named.length === 0;
    const projects = (all ? [...PROJECTS] : named).map(function (project) {
        return resolve(all ? WORKSPACE : process.cwd(), project);
    });
    const scratch = mkdtempSync(join(tmpdir(), 'admin-setup-wizard-check-'));
    try {
        let clean = all ? sameUiLibrary() : true;
        projects.forEach(function (project, index) {
            clean = checkProject(project, scratch, index) && clean;
        });

        return clean ? 0 : 1;
    } finally {
        rmSync(scratch, { recursive: true, force: true });
    }
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    process.exitCode = main(process.argv.slice(2));
}

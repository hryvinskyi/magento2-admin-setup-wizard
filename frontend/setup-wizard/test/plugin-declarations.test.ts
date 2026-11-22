/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The fixture plug-in type-checks against what this package and the admin UI kit publish — the SDK's declarations
 * (types/, declared afresh from the sources here, so the check never reads a stale copy) and the kit's in its
 * `frontend/admin-ui/types/` — and against nothing else: pointed at a declaration file that is not there, its check
 * fails on the SDK's specifier. Its tsconfig names one candidate location of the kit per layout the two packages are
 * installed in, and it checks clean in each of them, with nothing but the published declarations present. Its step
 * is drawn with the SDK's kit, and its build leaves every shared specifier to the page's import map.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

/** The SDK's specifier, and every specifier the page's import map resolves for every wizard. */
const SDK = '@hryvinskyi/admin-setup-wizard';
const SHARED: readonly string[] = ['preact', 'preact/hooks', 'preact/jsx-runtime', SDK];

const WORKSPACE = fileURLToPath(new URL('..', import.meta.url));
const TSC = join(WORKSPACE, 'node_modules/typescript/bin/tsc');
const PLUGIN_ENTRIES = join(WORKSPACE, 'test/fixtures/plugin/entries.mjs');
const scratch = mkdtempSync(join(tmpdir(), 'admin-setup-wizard-plugin-check-'));
after(() => rmSync(scratch, { recursive: true, force: true }));

/** The SDK's declarations, declared from the sources into the scratch directory. */
const DECLARED = join(scratch, 'declared');
before(() => {
    const run = spawnSync(
        process.execPath,
        [join(WORKSPACE, 'scripts/declarations.mjs'), '--out', DECLARED],
        { cwd: WORKSPACE, encoding: 'utf8' },
    );
    assert.equal(run.status, 0, `${run.stdout}${run.stderr}`);
});

/**
 * The kit's published declarations, wherever this checkout has the kit: found from its built module, which the test
 * processes' resolve hook finds (`view/adminhtml/web/js/admin-ui/kit.js` in the kit's directory).
 */
const KIT_TYPES = fileURLToPath(
    new URL('../../../../../frontend/admin-ui/types', import.meta.resolve('@hryvinskyi/admin-ui')),
);

function check(project: string): { readonly status: number | null; readonly output: string } {
    const result = spawnSync(process.execPath, [TSC, '--noEmit', '-p', project], { cwd: WORKSPACE, encoding: 'utf8' });
    return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

/**
 * A project tree holding this module at `module` and the kit at `kit` (both relative to the tree's root), each with
 * its published declarations alone, and the fixture plug-in with this workspace's installed packages; returns the
 * plug-in's tsconfig in it.
 */
function layout(name: string, module: string, kit: string): string {
    const root = join(scratch, name);
    const workspace = join(root, module, 'frontend/setup-wizard');
    cpSync(DECLARED, join(workspace, 'types'), { recursive: true });
    cpSync(join(WORKSPACE, 'test/fixtures/plugin'), join(workspace, 'test/fixtures/plugin'), { recursive: true });
    symlinkSync(join(WORKSPACE, 'node_modules'), join(workspace, 'node_modules'), 'dir');
    mkdirSync(join(root, kit, 'frontend/admin-ui'), { recursive: true });
    cpSync(KIT_TYPES, join(root, kit, 'frontend/admin-ui/types'), { recursive: true });
    return join(workspace, 'test/fixtures/plugin/tsconfig.json');
}

describe('the fixture plug-in', () => {
    it('type-checks in every layout the two packages are installed in, finding the kit from its tsconfig', () => {
        const layouts = {
            'both checked out under one vendor directory': [
                'app/code/Hryvinskyi/AdminSetupWizard',
                'app/code/Hryvinskyi/AdminUi',
            ],
            'both installed by Composer': [
                'vendor/hryvinskyi/magento2-admin-setup-wizard',
                'vendor/hryvinskyi/magento2-admin-ui',
            ],
            'this module checked out, the kit installed by Composer': [
                'app/code/Hryvinskyi/AdminSetupWizard',
                'vendor/hryvinskyi/magento2-admin-ui',
            ],
        } as const;
        Object.entries(layouts).forEach(([name, [module, kit]], index) => {
            const run = check(layout(`layout-${index}`, module, kit));

            assert.equal(run.status, 0, `${name}:\n${run.output}`);
        });
    });

    it('fails its check when the kit is in none of the places its tsconfig names', () => {
        const project = layout('no-kit', 'app/code/Hryvinskyi/AdminSetupWizard', 'elsewhere/admin-ui');
        const run = check(project);

        assert.notEqual(run.status, 0);
        assert.match(run.output, /Cannot find module '@hryvinskyi\/admin-ui'/);
    });

    it('builds its kit-drawn step importing only the shared specifiers, so it carries no copy of the kit', () => {
        const out = join(scratch, 'built');
        const build = spawnSync(
            process.execPath,
            [join(WORKSPACE, 'scripts/build.mjs'), '--entries', PLUGIN_ENTRIES, '--out', out],
            { cwd: WORKSPACE, encoding: 'utf8' },
        );
        assert.equal(build.status, 0, `${build.stdout}${build.stderr}`);

        const bundle = readFileSync(join(out, 'wizard-plugin.js'), 'utf8');
        const imports = new Set([...bundle.matchAll(/from"([^"]+)"/g)].map((match) => match[1]));
        assert.ok(imports.has(SDK), 'the kit comes from the SDK the page loads');
        assert.deepEqual([...imports].filter((specifier) => !SHARED.includes(specifier ?? '')), []);
    });

    it('fails its check when its tsconfig points the SDK\'s specifier at nothing', () => {
        const project = join(scratch, 'tsconfig.json');
        writeFileSync(project, JSON.stringify({
            extends: layout('no-sdk', 'app/code/Hryvinskyi/AdminSetupWizard', 'app/code/Hryvinskyi/AdminUi'),
            compilerOptions: { paths: { '@hryvinskyi/admin-setup-wizard': ['./nothing/index.d.ts'] } },
        }));
        const run = check(project);

        assert.notEqual(run.status, 0);
        assert.match(run.output, /Cannot find module '@hryvinskyi\/admin-setup-wizard'/);
    });
});

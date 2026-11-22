/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * Publishes the SDK's type declarations into types/ (or `--out <dir>`): what a step plug-in of another package
 * type-checks against, by mapping the SDK's bare specifier to `types/sdk/index.d.ts` in its own tsconfig. Only the
 * SDK's entry module and the modules it reaches are declared, with the workspace's own TypeScript and without the
 * Node types, so a plug-in needs nothing but the UI library's and the admin UI kit's own declarations beside them.
 * What the SDK takes from the kit is declared as an import of the kit's specifier, `@hryvinskyi/admin-ui`, resolved
 * here to the kit's published declarations wherever the kit is found (scripts/admin-ui.mjs).
 *
 * The directory is replaced as a whole, so a declaration whose source is gone does not linger; trailing whitespace
 * the emitter leaves (after a union's `=` when a comment opens its first member) is trimmed. The output is
 * deterministic, so verify-build can compare it byte for byte.
 */
import { execFileSync } from 'node:child_process';
import { mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { kitTypes } from './admin-ui.mjs';
import { mappedConfig } from './check.mjs';

const WORKSPACE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_OUT = resolve(WORKSPACE, 'types');
const TSC = resolve(WORKSPACE, 'node_modules/typescript/bin/tsc');

/**
 * Trims trailing whitespace from every declaration under a directory.
 *
 * @param {string} dir
 */
async function trim(dir) {
    const entries = await readdir(dir, { recursive: true, withFileTypes: true });
    for (const entry of entries.filter((item) => item.isFile())) {
        const file = join(entry.parentPath, entry.name);
        const text = await readFile(file, 'utf8');
        await writeFile(file, text.replace(/[ \t]+$/gm, ''));
    }
}

const { values } = parseArgs({ options: { out: { type: 'string' } } });
const outDir = resolve(values.out ?? DEFAULT_OUT);
const scratch = `${outDir}.tmp-${process.pid}`;

const configs = await mkdtemp(join(tmpdir(), 'admin-setup-wizard-declarations-'));

await rm(scratch, { recursive: true, force: true });
try {
    const project = join(configs, 'tsconfig.json');
    await writeFile(project, JSON.stringify(mappedConfig(resolve(WORKSPACE, 'tsconfig.sdk.json'), kitTypes())));
    execFileSync(process.execPath, [TSC, '-p', project, '--outDir', scratch], {
        cwd: WORKSPACE,
        stdio: 'inherit',
    });
    await trim(scratch);
    await rm(outDir, { recursive: true, force: true });
    await rename(scratch, outDir);
} finally {
    await rm(scratch, { recursive: true, force: true });
    await rm(configs, { recursive: true, force: true });
}
console.log(`Declared the SDK into ${outDir}`);

/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The data the server sends this plug-in: a row limit per scope, keyed by scope id. Parsed while the plug-in
 * registers, so data of the wrong shape keeps the plug-in out of the page.
 */
import {
    finite,
    isScopeId,
    keyed,
    record,
    type ScopeId,
    type ScopeTree,
} from '@hryvinskyi/admin-setup-wizard';

export interface PluginData {
    /** The row limit that applies at a scope: its own, else the nearest ancestor's; null when none is set. */
    limitAt(tree: ScopeTree, scope: ScopeId): number | null;
}

export function parsePluginData(value: unknown): PluginData {
    const limits = keyed(
        value,
        '$.extensions.test_plugin',
        { guard: isScopeId, expected: 'a scope id' },
        (item, path) => finite(record(item, path)['limit'], `${path}.limit`),
    );
    return {
        limitAt: (tree, scope) => tree.chain(scope).map((id) => limits.get(id)).find((limit) => limit !== undefined)
            ?? null,
    };
}

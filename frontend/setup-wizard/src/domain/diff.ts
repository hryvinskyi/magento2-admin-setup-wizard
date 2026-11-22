/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The pending setting changes of a draft, and the save request that carries them. A change is a real difference
 * from the stored snapshot: setting a scope's own value, or removing it so the scope inherits. Items keep their own
 * pending changes and send them through their own endpoints.
 */
import { pendingItems, type Draft, type Edit } from './draft.ts';
import type { ScopeId } from './scope.ts';
import { sameValue, wireValueOf, type EditValue, type SettingKey } from './setting.ts';

export interface Change {
    readonly scope: ScopeId;
    readonly key: SettingKey;
    readonly edit: Edit<EditValue>;
}

export type WireChange =
    | { readonly scope: string; readonly key: string; readonly op: 'set'; readonly value: boolean | string }
    | { readonly scope: string; readonly key: string; readonly op: 'inherit' };

export interface SaveRequest {
    readonly changes: readonly WireChange[];
}

function isRealChange(draft: Draft, key: SettingKey, scope: ScopeId, edit: Edit<EditValue>): boolean {
    const stored = draft.snapshot.settings.get(key)?.stored.get(scope);
    if (edit.op === 'inherit') {
        return stored !== undefined;
    }
    return stored === undefined || !sameValue(edit.value, stored);
}

/**
 * Every pending setting change, ordered by scope (tree order), then by `order` (setting keys). Keys `order` leaves
 * out follow in the server's definition order.
 */
export function changes(draft: Draft, order: readonly SettingKey[] = []): readonly Change[] {
    const list: Change[] = [];
    for (const [key, edits] of draft.settingEdits) {
        for (const [scope, edit] of edits) {
            if (isRealChange(draft, key, scope, edit)) {
                list.push({ scope, key, edit });
            }
        }
    }

    const fallback: readonly SettingKey[] = [...draft.snapshot.settings.keys()];
    const rank = (key: SettingKey): number => {
        const position = order.indexOf(key);
        return position >= 0 ? position : order.length + fallback.indexOf(key);
    };
    const tree = draft.snapshot.tree;
    return list.sort((a, b) => tree.indexOf(a.scope) - tree.indexOf(b.scope) || rank(a.key) - rank(b.key));
}

/** Whether saving would send anything: a setting change, or an item with a pending change. */
export function hasPendingChanges(draft: Draft): boolean {
    return changes(draft).length > 0 || pendingItems(draft).length > 0;
}

function wireChange(change: Change): WireChange {
    return change.edit.op === 'inherit'
        ? { scope: change.scope, key: change.key, op: 'inherit' }
        : { scope: change.scope, key: change.key, op: 'set', value: wireValueOf(change.edit.value) };
}

/** The body of a settings save request: each change once, in the given order. */
export function toSaveRequest(list: readonly Change[]): SaveRequest {
    return { changes: list.map(wireChange) };
}

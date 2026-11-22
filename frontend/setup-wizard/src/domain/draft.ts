/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The wizard's working copy: the stored snapshot, the person's setting edits keyed by setting and scope, and each
 * draft item's sealed state. Nothing here reaches the store; a save sends the pending changes and the server answers
 * with what it holds next.
 *
 * Every operation returns a new draft. A setting edit that would leave a scope as it is stored is not kept, so the
 * setting edits are always exactly the pending setting changes. A scope where deployment configuration locks a
 * setting, or that lies below the setting's reach, cannot be edited; the default scope always has a value, so it
 * cannot inherit. An item's state is reached only through the functions its item registered: the draft never looks
 * inside it.
 */
import type { DraftItem, DraftItemId, FrameItem, ItemCell } from './draft-item.ts';
import { effectiveValue, isEditableAt, type OwnValues } from './inheritance.ts';
import { failure, success, type Result } from './result.ts';
import { DEFAULT_SCOPE, type ScopeId } from './scope.ts';
import {
    acceptsEdit,
    sameValue,
    UnknownSettingError,
    type EditValue,
    type SettingKey,
    type SettingValue,
} from './setting.ts';
import type { SettingState, WizardSnapshot } from './snapshot.ts';

export type Edit<V> = { readonly op: 'set'; readonly value: V } | { readonly op: 'inherit' };

/** A registered item and its state in this draft. */
export interface DraftItemEntry {
    readonly item: FrameItem;
    readonly cell: ItemCell;
}

export interface Draft {
    readonly snapshot: WizardSnapshot;
    readonly settingEdits: ReadonlyMap<SettingKey, ReadonlyMap<ScopeId, Edit<EditValue>>>;
    /** In the order the items were registered. */
    readonly items: ReadonlyMap<DraftItemId, DraftItemEntry>;
}

export type DraftRefusal =
    | 'unknown_scope'
    | 'unknown_setting'
    | 'out_of_reach'
    | 'locked'
    | 'default_scope'
    | 'wrong_kind';

/** Names one pending setting edit: a setting at a scope. */
export interface EditRef {
    readonly scope: ScopeId;
    readonly key: SettingKey;
}

/** Why an item edit changed nothing: the draft holds no such item, or the item refused the edit with its own code. */
export type ItemEditRefusal =
    | { readonly code: 'unknown_item' }
    | { readonly code: 'refused'; readonly reason: string };

const NO_EDITS: ReadonlyMap<ScopeId, never> = new Map<ScopeId, never>();

/**
 * The draft over a snapshot, with the state of every registered item whose slice the snapshot holds. An item the
 * snapshot holds no slice for (the person may not open it) is left out; a slice no item is registered for is
 * ignored.
 *
 * @throws RangeError when two items are registered under one id
 * @throws whatever an item's reader throws for a slice of the wrong shape
 */
export function createDraft(snapshot: WizardSnapshot, items: readonly FrameItem[] = []): Draft {
    const entries = new Map<DraftItemId, DraftItemEntry>();
    for (const item of items) {
        if (entries.has(item.id)) {
            throw new RangeError(`Two draft items are registered as ${item.id}`);
        }
        const slice = snapshot.items.get(item.id);
        if (slice !== undefined) {
            entries.set(item.id, Object.freeze({ item, cell: item.read(slice, `$.items[${JSON.stringify(item.id)}]`) }));
        }
    }
    return Object.freeze({ snapshot, settingEdits: new Map(), items: entries });
}

function settingState(draft: Draft, key: SettingKey): SettingState {
    const state = draft.snapshot.settings.get(key);
    if (state === undefined) {
        throw new UnknownSettingError(key);
    }
    return state;
}

function overlay<V>(stored: OwnValues<V>, edits: ReadonlyMap<ScopeId, Edit<V>>): OwnValues<V> {
    const own = new Map(stored);
    for (const [scope, edit] of edits) {
        if (edit.op === 'set') {
            own.set(scope, edit.value);
        } else {
            own.delete(scope);
        }
    }
    return own;
}

function withEdit<V>(
    edits: ReadonlyMap<ScopeId, Edit<V>>,
    scope: ScopeId,
    edit: Edit<V> | null,
): ReadonlyMap<ScopeId, Edit<V>> {
    const next = new Map(edits);
    if (edit === null) {
        next.delete(scope);
    } else {
        next.set(scope, edit);
    }
    return next;
}

function withSettingEdits(
    draft: Draft,
    key: SettingKey,
    edits: ReadonlyMap<ScopeId, Edit<EditValue>>,
): Draft {
    const settingEdits = new Map(draft.settingEdits);
    if (edits.size === 0) {
        settingEdits.delete(key);
    } else {
        settingEdits.set(key, edits);
    }
    return Object.freeze({ ...draft, settingEdits });
}

/** The values set at each scope once the edits apply. */
export function ownValues(draft: Draft, key: SettingKey): OwnValues<SettingValue> {
    return overlay<SettingValue>(settingState(draft, key).stored, draft.settingEdits.get(key) ?? NO_EDITS);
}

/** The value set at the scope itself, if any. */
export function ownAt(draft: Draft, scope: ScopeId, key: SettingKey): SettingValue | undefined {
    draft.snapshot.tree.get(scope);
    return ownValues(draft, key).get(scope);
}

/** The value that applies at the scope once the edits apply. */
export function effectiveAt(draft: Draft, scope: ScopeId, key: SettingKey): SettingValue {
    return effectiveValue<SettingValue>(
        draft.snapshot.tree,
        ownValues(draft, key),
        settingState(draft, key).builtIn,
        scope,
    );
}

/** Why the setting cannot be changed at the scope, when deployment configuration locks it there. */
export function lockAt(draft: Draft, scope: ScopeId, key: SettingKey): string | undefined {
    return settingState(draft, key).locks.get(scope);
}

/** Whether the setting can be set at the scope at all (its reach). */
export function isWithinReach(draft: Draft, scope: ScopeId, key: SettingKey): boolean {
    return isEditableAt(settingState(draft, key).definition, draft.snapshot.tree.get(scope));
}

function writable(draft: Draft, scope: ScopeId, key: SettingKey): Result<SettingState, DraftRefusal> {
    if (!draft.snapshot.tree.has(scope)) {
        return failure('unknown_scope');
    }
    const state = draft.snapshot.settings.get(key);
    if (state === undefined) {
        return failure('unknown_setting');
    }
    if (!isEditableAt(state.definition, draft.snapshot.tree.get(scope))) {
        return failure('out_of_reach');
    }
    if (state.locks.has(scope)) {
        return failure('locked');
    }
    return success(state);
}

/**
 * Whether the value is blank replacement text for a secret the scope itself holds as not set (its own row, or at
 * the default scope the built-in value): there is nothing to replace and nothing typed, so it changes nothing. At a
 * scope that inherits, blank replacement text is how an override starts, so it stays an edit there.
 */
function replacesNothing(state: SettingState, scope: ScopeId, value: EditValue): boolean {
    if (typeof value !== 'object' || value.replace.trim() !== '') {
        return false;
    }
    const own = state.stored.get(scope) ?? (scope === DEFAULT_SCOPE ? state.builtIn : undefined);
    return typeof own === 'object' && 'set' in own && !own.set;
}

/** Give the scope its own value. */
export function setValue(draft: Draft, scope: ScopeId, key: SettingKey, value: EditValue): Result<Draft, DraftRefusal> {
    const checked = writable(draft, scope, key);
    if (!checked.ok) {
        return checked;
    }
    if (!acceptsEdit(checked.value.definition.kind, value)) {
        return failure('wrong_kind');
    }
    const stored = checked.value.stored.get(scope);
    const unchanged = (stored !== undefined && sameValue(value, stored)) || replacesNothing(checked.value, scope, value);
    const edits = withEdit(draft.settingEdits.get(key) ?? NO_EDITS, scope, unchanged ? null : { op: 'set', value });
    return success(withSettingEdits(draft, key, edits));
}

/** Remove the scope's own value, so it inherits again. */
export function inheritValue(draft: Draft, scope: ScopeId, key: SettingKey): Result<Draft, DraftRefusal> {
    if (scope === DEFAULT_SCOPE) {
        return failure('default_scope');
    }
    const checked = writable(draft, scope, key);
    if (!checked.ok) {
        return checked;
    }
    const unchanged = !checked.value.stored.has(scope);
    const edits = withEdit(draft.settingEdits.get(key) ?? NO_EDITS, scope, unchanged ? null : { op: 'inherit' });
    return success(withSettingEdits(draft, key, edits));
}

/** Drop the pending edit of one setting at one scope. */
export function resetAt(draft: Draft, ref: EditRef): Draft {
    return withSettingEdits(draft, ref.key, withEdit(draft.settingEdits.get(ref.key) ?? NO_EDITS, ref.scope, null));
}

function withItemEntries(draft: Draft, change: (entry: DraftItemEntry) => ItemCell): Draft {
    const items = new Map<DraftItemId, DraftItemEntry>();
    for (const [id, entry] of draft.items) {
        items.set(id, Object.freeze({ item: entry.item, cell: change(entry) }));
    }
    return Object.freeze({ ...draft, items });
}

/** Drop every pending change: the setting edits, and each item's own. */
export function reset(draft: Draft): Draft {
    const cleared = Object.freeze({ ...draft, settingEdits: new Map<SettingKey, ReadonlyMap<ScopeId, Edit<EditValue>>>() });
    return withItemEntries(cleared, (entry) => entry.item.discard(entry.cell));
}

/**
 * Give one item a new cell (an edit, a discarded row, the state after its save). A draft that holds no item of the
 * cell's id changes nothing. The cell must come from that item: the item refuses a foreign one on the next read.
 */
export function withItemCell(draft: Draft, cell: ItemCell): Draft {
    const entry = draft.items.get(cell.item);
    if (entry === undefined) {
        return draft;
    }
    const items = new Map(draft.items);
    items.set(cell.item, Object.freeze({ item: entry.item, cell }));
    return Object.freeze({ ...draft, items });
}

/** The state of one item in the draft, read through the item that sealed it; undefined when the draft lacks it. */
export function itemState<S, E>(draft: Draft, item: DraftItem<S, E>): S | undefined {
    const entry = draft.items.get(item.id);
    return entry === undefined ? undefined : item.stateOf(entry.cell);
}

/** Apply one edit to an item's state. */
export function editItem<S, E>(draft: Draft, item: DraftItem<S, E>, edit: E): Result<Draft, ItemEditRefusal> {
    const entry = draft.items.get(item.id);
    if (entry === undefined) {
        return failure({ code: 'unknown_item' });
    }
    const next = item.edit(entry.cell, edit);
    return next.ok ? success(withItemCell(draft, next.value)) : failure({ code: 'refused', reason: next.error });
}

/** Drop the pending change one of an item's review rows names. */
export function discardItemRow(draft: Draft, id: DraftItemId, row: string): Draft {
    const entry = draft.items.get(id);
    return entry === undefined ? draft : withItemCell(draft, entry.item.discardRow(entry.cell, row));
}

/** The items with pending changes, in registration order. */
export function pendingItems(draft: Draft): readonly DraftItemEntry[] {
    return [...draft.items.values()].filter((entry) => entry.item.isPending(entry.cell));
}

function applySettingEdit(draft: Draft, scope: ScopeId, key: SettingKey, edit: Edit<EditValue>): Draft {
    const applied = edit.op === 'set' ? setValue(draft, scope, key, edit.value) : inheritValue(draft, scope, key);
    return applied.ok ? applied.value : draft;
}

/**
 * Move the draft's settings onto a new snapshot (what a settings save answers), keeping only the setting edits
 * `keep` names. A kept edit the new snapshot already holds, or can no longer take (its scope or setting is gone, or
 * now locked), is dropped. The items keep their states: a settings save does not touch them.
 */
export function rebase(draft: Draft, snapshot: WizardSnapshot, keep: (ref: EditRef) => boolean): Draft {
    let next: Draft = Object.freeze({ snapshot, settingEdits: new Map(), items: draft.items });
    for (const [key, edits] of draft.settingEdits) {
        for (const [scope, edit] of edits) {
            if (keep({ scope, key })) {
                next = applySettingEdit(next, scope, key, edit);
            }
        }
    }
    return next;
}

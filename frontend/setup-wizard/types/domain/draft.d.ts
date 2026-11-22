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
import { type OwnValues } from './inheritance.ts';
import { type Result } from './result.ts';
import { type ScopeId } from './scope.ts';
import { type EditValue, type SettingKey, type SettingValue } from './setting.ts';
import type { WizardSnapshot } from './snapshot.ts';
export type Edit<V> = {
    readonly op: 'set';
    readonly value: V;
} | {
    readonly op: 'inherit';
};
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
export type DraftRefusal = 'unknown_scope' | 'unknown_setting' | 'out_of_reach' | 'locked' | 'default_scope' | 'wrong_kind';
/** Names one pending setting edit: a setting at a scope. */
export interface EditRef {
    readonly scope: ScopeId;
    readonly key: SettingKey;
}
/** Why an item edit changed nothing: the draft holds no such item, or the item refused the edit with its own code. */
export type ItemEditRefusal = {
    readonly code: 'unknown_item';
} | {
    readonly code: 'refused';
    readonly reason: string;
};
/**
 * The draft over a snapshot, with the state of every registered item whose slice the snapshot holds. An item the
 * snapshot holds no slice for (the person may not open it) is left out; a slice no item is registered for is
 * ignored.
 *
 * @throws RangeError when two items are registered under one id
 * @throws whatever an item's reader throws for a slice of the wrong shape
 */
export declare function createDraft(snapshot: WizardSnapshot, items?: readonly FrameItem[]): Draft;
/** The values set at each scope once the edits apply. */
export declare function ownValues(draft: Draft, key: SettingKey): OwnValues<SettingValue>;
/** The value set at the scope itself, if any. */
export declare function ownAt(draft: Draft, scope: ScopeId, key: SettingKey): SettingValue | undefined;
/** The value that applies at the scope once the edits apply. */
export declare function effectiveAt(draft: Draft, scope: ScopeId, key: SettingKey): SettingValue;
/** Why the setting cannot be changed at the scope, when deployment configuration locks it there. */
export declare function lockAt(draft: Draft, scope: ScopeId, key: SettingKey): string | undefined;
/** Whether the setting can be set at the scope at all (its reach). */
export declare function isWithinReach(draft: Draft, scope: ScopeId, key: SettingKey): boolean;
/** Give the scope its own value. */
export declare function setValue(draft: Draft, scope: ScopeId, key: SettingKey, value: EditValue): Result<Draft, DraftRefusal>;
/** Remove the scope's own value, so it inherits again. */
export declare function inheritValue(draft: Draft, scope: ScopeId, key: SettingKey): Result<Draft, DraftRefusal>;
/** Drop the pending edit of one setting at one scope. */
export declare function resetAt(draft: Draft, ref: EditRef): Draft;
/** Drop every pending change: the setting edits, and each item's own. */
export declare function reset(draft: Draft): Draft;
/**
 * Give one item a new cell (an edit, a discarded row, the state after its save). A draft that holds no item of the
 * cell's id changes nothing. The cell must come from that item: the item refuses a foreign one on the next read.
 */
export declare function withItemCell(draft: Draft, cell: ItemCell): Draft;
/** The state of one item in the draft, read through the item that sealed it; undefined when the draft lacks it. */
export declare function itemState<S, E>(draft: Draft, item: DraftItem<S, E>): S | undefined;
/** Apply one edit to an item's state. */
export declare function editItem<S, E>(draft: Draft, item: DraftItem<S, E>, edit: E): Result<Draft, ItemEditRefusal>;
/** Drop the pending change one of an item's review rows names. */
export declare function discardItemRow(draft: Draft, id: DraftItemId, row: string): Draft;
/** The items with pending changes, in registration order. */
export declare function pendingItems(draft: Draft): readonly DraftItemEntry[];
/**
 * Move the draft's settings onto a new snapshot (what a settings save answers), keeping only the setting edits
 * `keep` names. A kept edit the new snapshot already holds, or can no longer take (its scope or setting is gone, or
 * now locked), is dropped. The items keep their states: a settings save does not touch them.
 */
export declare function rebase(draft: Draft, snapshot: WizardSnapshot, keep: (ref: EditRef) => boolean): Draft;

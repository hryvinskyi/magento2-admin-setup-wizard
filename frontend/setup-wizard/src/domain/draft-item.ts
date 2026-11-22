/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * A draft item: something a step plug-in edits in a wizard that is not a setting (rows of its own, a switch per
 * entry), with a state only the plug-in understands and a save endpoint of its own module.
 *
 * The plug-in describes the item as a model over its own state type; the frame carries that state inside the draft
 * as a sealed cell and reaches it only through the functions the model registered. A cell is sealed by the item that
 * made it: only that item can open it again, so no code can read one item's state as another's, and nothing needs
 * to cast.
 */
import type { Brand } from '@hryvinskyi/admin-ui';
import type { JsonObject } from '@hryvinskyi/admin-ui';
import { failure, success, type Result } from './result.ts';
import type { ScopeId } from './scope.ts';
import type { StepId } from './steps.ts';

export type DraftItemId = Brand<string, 'DraftItemId'>;

/** A lower-case letter, then up to 31 lower-case letters, digits and underscores: what the server registers. */
const DRAFT_ITEM_ID = /^[a-z][a-z0-9_]{0,31}$/;

export const isDraftItemId = (raw: string): raw is DraftItemId => DRAFT_ITEM_ID.test(raw);

export function parseDraftItemId(raw: string): DraftItemId | null {
    return isDraftItemId(raw) ? raw : null;
}

/** For ids the code itself spells; throws on a malformed one. */
export function requireDraftItemId(raw: string): DraftItemId {
    if (!isDraftItemId(raw)) {
        throw new RangeError(`Not a draft item id: ${raw}`);
    }
    return raw;
}

/** One pending change of an item, as the review lists it. The item words it; the frame only places it. */
export interface ItemReviewRow {
    /** Names the row among the item's own rows; the same pending change keeps the same key. */
    readonly key: string;
    /** The step that owns the change, which the review groups rows by. */
    readonly step: StepId;
    readonly label: string;
    /** What is stored now. */
    readonly current: string;
    /** What saving would store. */
    readonly next: string;
    /**
     * Where the change applies, for an item whose rows differ by scope (a text per store view); left out, the row
     * applies to no one scope. A scope the wizard does not hold shows no scope.
     */
    readonly scope?: ScopeId;
}

/**
 * Why an item's state cannot be saved as it stands (a required text still empty, a number out of range), the way a
 * setting's issue says it. The item words it; the frame places it on the step and the review row it names. The
 * item's endpoint checks every value again and stays the authority.
 */
export interface ItemIssue {
    /** The step that shows the issue: its Continue is held back while the issue stands. */
    readonly step: StepId;
    /** The key of the review row the issue belongs to; null for the item as a whole. */
    readonly row: string | null;
    /** Worded by the item, for the person. */
    readonly message: string;
}

/**
 * What a plug-in declares about its item's state: `S` is the state, `E` one edit. Pure — no request, no clock.
 */
export interface DraftItemModel<S, E> {
    readonly id: DraftItemId;
    /**
     * The state the page starts from, read from the item's slice of the server's state. The slice is untrusted:
     * a wrong shape throws an error naming the first wrong path, which starts with `path`.
     */
    read(slice: JsonObject, path: string): S;
    /** Applies one edit; a refused edit answers the item's own refusal code and changes nothing. */
    edit(state: S, edit: E): Result<S, string>;
    /** Whether the state holds changes the store does not hold yet. */
    isPending(state: S): boolean;
    /** One row per pending change, in the order the review shows them; every key differs from the others. */
    reviewRows(state: S): readonly ItemReviewRow[];
    /** The state without any pending change. */
    discard(state: S): S;
    /** The state without the pending change one review row names; an unknown key changes nothing. */
    discardRow(state: S, row: string): S;
    /** What keeps the state from being saved as it stands; left out, the item never reports an issue. */
    issues?(state: S): readonly ItemIssue[];
}

/** An item's state as the draft carries it: sealed by the item that made it, opaque to everything else. */
export interface ItemCell {
    readonly item: DraftItemId;
}

/** An item as the frame drives it: every operation takes and gives sealed cells, never the item's state. */
export interface FrameItem {
    readonly id: DraftItemId;
    /** @throws whatever the model's reader throws for a slice of the wrong shape */
    read(slice: JsonObject, path: string): ItemCell;
    isPending(cell: ItemCell): boolean;
    reviewRows(cell: ItemCell): readonly ItemReviewRow[];
    discard(cell: ItemCell): ItemCell;
    discardRow(cell: ItemCell, row: string): ItemCell;
    /** @throws whatever the model's issues function throws */
    issues(cell: ItemCell): readonly ItemIssue[];
}

/** The item as its own plug-in holds it: the frame's operations, plus typed access to the state it sealed. */
export interface DraftItem<S, E> extends FrameItem {
    /** @throws ForeignItemCellError when this item did not seal the cell */
    stateOf(cell: ItemCell): S;
    cellOf(state: S): ItemCell;
    /** @throws ForeignItemCellError when this item did not seal the cell */
    edit(cell: ItemCell, edit: E): Result<ItemCell, string>;
}

/** A cell reached an item that did not seal it: a programming error, never a person's mistake. */
export class ForeignItemCellError extends Error {
    readonly item: string;

    constructor(item: string, owner: string) {
        super(`The draft item ${item} cannot open a cell of ${owner}`);
        this.name = 'ForeignItemCellError';
        this.item = item;
    }
}

/** A draft item id the draft does not hold reached a query: a programming error, not a person's mistake. */
export class UnknownDraftItemError extends Error {
    readonly item: string;

    constructor(item: string) {
        super(`The draft item ${item} is not registered on this page, or the server sent no state for it`);
        this.name = 'UnknownDraftItemError';
        this.item = item;
    }
}

const NO_ISSUES: readonly ItemIssue[] = Object.freeze([]);

/** Seals the model's states into cells and opens them again. Each call makes a seal of its own. */
export function createDraftItem<S, E>(model: DraftItemModel<S, E>): DraftItem<S, E> {
    const sealed = new WeakMap<ItemCell, { readonly state: S }>();
    const cellOf = (state: S): ItemCell => {
        const cell: ItemCell = Object.freeze({ item: model.id });
        sealed.set(cell, Object.freeze({ state }));
        return cell;
    };
    const stateOf = (cell: ItemCell): S => {
        const box = sealed.get(cell);
        if (box === undefined) {
            throw new ForeignItemCellError(model.id, cell.item);
        }
        return box.state;
    };

    return Object.freeze({
        id: model.id,
        read: (slice: JsonObject, path: string): ItemCell => cellOf(model.read(slice, path)),
        isPending: (cell: ItemCell): boolean => model.isPending(stateOf(cell)),
        reviewRows: (cell: ItemCell): readonly ItemReviewRow[] => model.reviewRows(stateOf(cell)),
        discard: (cell: ItemCell): ItemCell => cellOf(model.discard(stateOf(cell))),
        discardRow: (cell: ItemCell, row: string): ItemCell => cellOf(model.discardRow(stateOf(cell), row)),
        issues: (cell: ItemCell): readonly ItemIssue[] => {
            const state = stateOf(cell);
            return model.issues === undefined ? NO_ISSUES : model.issues(state);
        },
        stateOf,
        cellOf,
        edit: (cell: ItemCell, edit: E): Result<ItemCell, string> => {
            const next = model.edit(stateOf(cell), edit);
            return next.ok ? success(cellOf(next.value)) : failure(next.error);
        },
    });
}

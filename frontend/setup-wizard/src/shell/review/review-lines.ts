/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * What the review table shows for each pending change, and how it groups them.
 *
 * - A setting change is worded here, from the setting's kind: the value stored now (or, for a scope without a value
 *   of its own, the value it takes and where from) against the new value (or "Use inherited value" with the value
 *   the scope will take, and from where), at its scope.
 * - A draft item's row arrives worded by its item, at the scope it names (none when it names none). A scope the
 *   wizard does not hold is the item's fault: the line shows no scope, and the item and row are reported once.
 * - Lines gather under the step that owns them, in wizard order; lines of a step that is not on the page come last,
 *   in a group of their own. Inside a group the order of the rows stays: settings first, scope by scope, then each
 *   item's rows in registration order and in the order the item lists them, with or without a scope.
 *
 * Each line keeps the id of its review row, which a save's outcome is keyed by, and what discarding it drops.
 */
import {
    BUILT_IN,
    DEFAULT_SCOPE,
    effectiveValue,
    inheritedFrom,
    ownValues,
    type Draft,
    type DraftItemId,
    type Edit,
    type EditValue,
    type ReviewRef,
    type ReviewRow,
    type ScopeId,
    type ScopeTree,
    type ScopeType,
    type SettingState,
    type SettingValue,
    type StepId,
    type Translator,
    type ValueSource,
} from '@hryvinskyi/admin-setup-wizard';
import { scopeName, settingValueText } from './setting-wording.ts';

export interface LineScope {
    readonly id: ScopeId;
    readonly type: ScopeType;
    readonly name: string;
}

export interface ReviewLine {
    /** The review row's id: what a save's outcome for this change is keyed by. */
    readonly id: string;
    /** The step that owns the change. */
    readonly step: StepId;
    readonly label: string;
    /** Where the change applies; null for a draft item's row that names no scope the wizard holds. */
    readonly scope: LineScope | null;
    /** The value stored now, or the one the scope takes without a value of its own. */
    readonly current: string;
    /** Where `current` comes from when the scope has no value of its own. */
    readonly currentNote: string | null;
    /** The new value, or "Use inherited value". */
    readonly next: string;
    /** For "Use inherited value": the value the scope will take, and from where. */
    readonly nextNote: string | null;
    /** What discarding the line drops from the draft. */
    readonly ref: ReviewRef;
}

export interface ReviewGroup {
    /** The owning step; null for lines whose step is not placed on the page. */
    readonly step: StepId | null;
    readonly lines: readonly ReviewLine[];
}

type Sides = Pick<ReviewLine, 'current' | 'currentNote' | 'next' | 'nextNote'>;

/** One setting change seen from its scope, with how its values read. */
interface Comparison {
    readonly tree: ScopeTree;
    readonly scope: ScopeId;
    readonly state: SettingState;
    /** The values set at each scope once the draft's edits apply. */
    readonly after: ReadonlyMap<ScopeId, SettingValue>;
    readonly show: (value: SettingValue) => string;
    readonly translator: Translator;
}

const nameOf = (comparison: Comparison, scope: ScopeId): string =>
    scopeName(comparison.tree.get(scope), comparison.translator);

/** Where a scope without a value of its own takes its value from, said as a note under the value. */
function inheritedNote(comparison: Comparison, source: ValueSource): string {
    const { translator, scope } = comparison;
    if (source !== BUILT_IN) {
        return translator.t('frame.origin.inherited', nameOf(comparison, source));
    }
    return translator.t(scope === DEFAULT_SCOPE ? 'frame.review.built_in' : 'frame.origin.inherited_built_in');
}

function currentSide(comparison: Comparison): Pick<Sides, 'current' | 'currentNote'> {
    const { tree, scope, state, show } = comparison;
    const own = state.stored.get(scope);
    if (own !== undefined) {
        return { current: show(own), currentNote: null };
    }
    return {
        current: show(effectiveValue<SettingValue>(tree, state.stored, state.builtIn, scope)),
        currentNote: inheritedNote(comparison, inheritedFrom(tree, state.stored, scope)),
    };
}

type EditOf<K extends Edit<EditValue>['op']> = Extract<Edit<EditValue>, { readonly op: K }>;

/** The new side of each kind of edit: the value set, or the value an inheriting scope will take and from where. */
type NextSide<K extends Edit<EditValue>['op']> =
    (comparison: Comparison, edit: EditOf<K>) => Pick<Sides, 'next' | 'nextNote'>;

const NEXT_SIDE: { readonly [K in Edit<EditValue>['op']]: NextSide<K> } = {
    set: (comparison, edit) => ({ next: comparison.show(edit.value), nextNote: null }),
    inherit: (comparison) => {
        const { tree, scope, state, after, show, translator } = comparison;
        const source = inheritedFrom(tree, after, scope);
        const sourceName = source === BUILT_IN ? translator.t('frame.review.built_in') : nameOf(comparison, source);
        return {
            next: translator.t('frame.action.inherit'),
            nextNote: translator.t(
                'frame.review.inherited_value',
                sourceName,
                show(effectiveValue<SettingValue>(tree, after, state.builtIn, scope)),
            ),
        };
    },
};

function nextSide<K extends Edit<EditValue>['op']>(
    comparison: Comparison,
    edit: EditOf<K> & { readonly op: K },
): Pick<Sides, 'next' | 'nextNote'> {
    const side: NextSide<K> = NEXT_SIDE[edit.op];
    return side(comparison, edit);
}

type RowOf<K extends ReviewRow['kind']> = Extract<ReviewRow, { readonly kind: K }>;

/** Told of an item row that names a scope the wizard does not hold. */
export type UnknownScopeReport = (item: DraftItemId, row: string, scope: ScopeId) => void;

interface LineContext {
    readonly draft: Draft;
    readonly translator: Translator;
    readonly onUnknownScope: UnknownScopeReport;
}

type LineBuilder<K extends ReviewRow['kind']> = (row: RowOf<K>, context: LineContext) => ReviewLine | null;

const lineScope = (tree: ScopeTree, scope: ScopeId, translator: Translator): LineScope => {
    const target = tree.get(scope);
    return { id: target.id, type: target.type, name: scopeName(target, translator) };
};

/** The scope an item row names, when the wizard holds it; one it does not hold is reported and shown as none. */
function itemScope(row: RowOf<'item'>, context: LineContext): LineScope | null {
    const scope = row.row.scope;
    if (scope === undefined) {
        return null;
    }
    const tree = context.draft.snapshot.tree;
    if (!tree.has(scope)) {
        context.onUnknownScope(row.item, row.row.key, scope);
        return null;
    }
    return lineScope(tree, scope, context.translator);
}

/** How each kind of review row becomes a line; null for a setting or scope the snapshot no longer holds. */
const LINES: { readonly [K in ReviewRow['kind']]: LineBuilder<K> } = {
    setting: (row, { draft, translator }) => {
        const { scope, key, edit } = row.change;
        const tree = draft.snapshot.tree;
        const state = draft.snapshot.settings.get(key);
        if (state === undefined || !tree.has(scope)) {
            return null;
        }
        const comparison: Comparison = {
            tree,
            scope,
            state,
            after: ownValues(draft, key),
            show: (value) => settingValueText(state.definition, value, translator),
            translator,
        };
        return {
            id: row.id,
            step: state.definition.step,
            label: state.definition.label,
            scope: lineScope(tree, scope, translator),
            ...currentSide(comparison),
            ...nextSide(comparison, edit),
            ref: { kind: 'setting', scope, key },
        };
    },
    item: (row, context) => ({
        id: row.id,
        step: row.row.step,
        label: row.row.label,
        scope: itemScope(row, context),
        current: row.row.current,
        currentNote: null,
        next: row.row.next,
        nextNote: null,
        ref: { kind: 'item', item: row.item, row: row.row.key },
    }),
};

function lineOf<K extends ReviewRow['kind']>(
    row: RowOf<K> & { readonly kind: K },
    context: LineContext,
): ReviewLine | null {
    const build: LineBuilder<K> = LINES[row.kind];
    return build(row, context);
}

const IGNORE_UNKNOWN_SCOPE: UnknownScopeReport = () => undefined;

/** One line per review row, in the rows' order; an item row's unknown scope is told to `onUnknownScope`. */
export function reviewLines(
    draft: Draft,
    rows: readonly ReviewRow[],
    translator: Translator,
    onUnknownScope: UnknownScopeReport = IGNORE_UNKNOWN_SCOPE,
): readonly ReviewLine[] {
    const context: LineContext = { draft, translator, onUnknownScope };
    return rows.flatMap((row) => lineOf(row, context) ?? []);
}

/** Lines gathered under the step that owns them, in step order; lines of a step that is not placed come last. */
export function groupLines(lines: readonly ReviewLine[], order: readonly StepId[]): readonly ReviewGroup[] {
    const placed = order.flatMap((step): ReviewGroup[] => {
        const own = lines.filter((line) => line.step === step);
        return own.length === 0 ? [] : [{ step, lines: own }];
    });
    const unplaced = lines.filter((line) => !order.includes(line.step));
    return unplaced.length === 0 ? placed : [...placed, { step: null, lines: unplaced }];
}

/** How many scopes the lines touch; a draft item's line without a scope belongs to none. */
export const scopeCount = (lines: readonly ReviewLine[]): number =>
    new Set(lines.flatMap((line) => (line.scope === null ? [] : [line.scope.id]))).size;

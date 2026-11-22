/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The wizard's working state and the one reducer that changes it: the draft, the scope being edited, the step
 * machine, the fields a person has touched at this scope, and where the last save stands.
 *
 * Actions form a closed set handled by an exhaustive map, so an action without a handler does not compile. A
 * refused change (a locked scope, a field out of reach, the default scope asked to inherit, an item refusing an
 * edit) leaves the state as it is: the page only offers what the draft accepts, so a refusal here is a guard, not a
 * message.
 *
 * While a save is in flight the draft, the scope and the step stay as they are, so what was sent is what the person
 * sees and the save settles on the very draft it sent: every edit and every move is ignored until the save settles.
 */
import {
    createDraft,
    editItem,
    effectiveAt,
    inheritValue,
    reset,
    setValue,
    type Draft,
    type ItemEditRefusal,
} from '../domain/draft.ts';
import type { DraftItem, FrameItem, ItemIssue } from '../domain/draft-item.ts';
import type { Result } from '../domain/result.ts';
import { discardChange, type ReviewRef } from '../domain/review.ts';
import { DEFAULT_SCOPE, type ScopeId } from '../domain/scope.ts';
import type { EditValue, SettingKey, SettingValue } from '../domain/setting.ts';
import type { WizardSnapshot } from '../domain/snapshot.ts';
import {
    continueStep,
    createStepMachine,
    skipStep,
    visitStep,
    type StepId,
    type StepMachine,
} from '../domain/steps.ts';
import type { SettingIssue } from '../domain/validation.ts';
import { allSaved, type SaveOutcome, type SaveReport } from './save-all.ts';

export type FieldKey = SettingKey;

export type SaveStatus =
    | { readonly status: 'idle' }
    | { readonly status: 'saving' }
    /** Every row's change was stored. */
    | { readonly status: 'saved'; readonly report: SaveReport }
    /** Some rows' changes were not stored; they are still pending, each with its row's outcome. */
    | { readonly status: 'failed'; readonly report: SaveReport };

export interface WizardState {
    readonly draft: Draft;
    readonly scope: ScopeId;
    readonly steps: StepMachine;
    /** Fields whose problems are shown at the current scope: touched by the person, or named by a refused Continue. */
    readonly touched: ReadonlySet<FieldKey>;
    readonly save: SaveStatus;
}

/** One edit of one item, bound to the item that understands it. */
export type ItemEdit = (draft: Draft) => Result<Draft, ItemEditRefusal>;

/** The action payload of an edit `edit` of the item `item`. */
export const itemEdit = <S, E>(item: DraftItem<S, E>, edit: E): ItemEdit =>
    (draft: Draft): Result<Draft, ItemEditRefusal> => editItem(draft, item, edit);

/** What a save that sent something settled into. */
export type SettledSave = Extract<SaveOutcome, { readonly kind: 'settled' }>;

/** Payload per action type. */
export interface WizardActions {
    set: { readonly scope: ScopeId; readonly key: SettingKey; readonly value: EditValue };
    inherit: { readonly scope: ScopeId; readonly key: SettingKey };
    /** Give the scope its own value, starting from the one it inherits (a secret starts blank: it is never known here). */
    override: { readonly scope: ScopeId; readonly key: SettingKey };
    editItem: { readonly edit: ItemEdit };
    /** Switch the scope being edited; what was touched belongs to the old scope and is forgotten, the draft stays. */
    setScope: { readonly scope: ScopeId };
    visitStep: { readonly step: StepId };
    /**
     * Complete the current step unless issues hold it back: its settings' `issues` (whose fields are then shown as
     * touched) or the issues its draft items report on it.
     */
    continueStep: { readonly issues: readonly SettingIssue[]; readonly itemIssues: readonly ItemIssue[] };
    skipStep: Readonly<Record<never, never>>;
    touch: { readonly key: FieldKey };
    discardChange: { readonly ref: ReviewRef };
    discardAll: Readonly<Record<never, never>>;
    saveStarted: Readonly<Record<never, never>>;
    /** The calls were made; the outcome's draft is the sent draft settled on every answer. */
    saveSettled: { readonly outcome: SettledSave };
    /** The save ended with nothing to report (nothing was pending, or it was aborted before any answer): back to idle. */
    saveCancelled: Readonly<Record<never, never>>;
}

export type WizardAction<K extends keyof WizardActions = keyof WizardActions> = {
    [P in K]: { readonly type: P } & WizardActions[P];
}[K];

export interface WizardStart {
    readonly snapshot: WizardSnapshot;
    /** The registered draft items, in registration order. */
    readonly items?: readonly FrameItem[];
    readonly scope: ScopeId;
    /** Every step, in order; must not be empty. */
    readonly steps: readonly StepId[];
    /** The step shown first; left out, the first of `steps`. */
    readonly step?: StepId;
}

/**
 * @throws RangeError when the steps are empty or repeat an id, the start step is not among them, or the scope is not in the tree.
 * @throws whatever an item's reader throws for a slice of the wrong shape
 */
export function createWizardState(start: WizardStart): WizardState {
    const machine = createStepMachine(start.steps, start.step);
    if (!machine.ok) {
        throw new RangeError(`The wizard cannot start with these steps: ${machine.error.code}`);
    }
    if (!start.snapshot.tree.has(start.scope)) {
        throw new RangeError(`The wizard cannot start at an unknown scope: ${start.scope}`);
    }
    return {
        draft: createDraft(start.snapshot, start.items ?? []),
        scope: start.scope,
        steps: machine.value,
        touched: new Set(),
        save: { status: 'idle' },
    };
}

/** The value a scope starts with when it overrides what it inherits. */
function overrideValueOf(value: SettingValue): EditValue {
    return typeof value === 'object' ? { replace: '' } : value;
}

function withDraft<E>(state: WizardState, result: Result<Draft, E>): WizardState {
    return result.ok ? { ...state, draft: result.value } : state;
}

function withMachine(state: WizardState, result: Result<StepMachine, unknown>): WizardState {
    return result.ok ? { ...state, steps: result.value } : state;
}

/** Where the save stands once its calls were made: nothing answered, everything stored, or some rows not. */
function settledStatus(outcome: SettledSave): SaveStatus {
    if (outcome.report.rows.size === 0) {
        return { status: 'idle' };
    }
    return allSaved(outcome.report)
        ? { status: 'saved', report: outcome.report }
        : { status: 'failed', report: outcome.report };
}

const NO_TOUCHED: ReadonlySet<FieldKey> = new Set();

const handlers: { readonly [K in keyof WizardActions]: (state: WizardState, action: WizardAction<K>) => WizardState } = {
    set: (state, action) => withDraft(state, setValue(state.draft, action.scope, action.key, action.value)),
    inherit: (state, action) => withDraft(state, inheritValue(state.draft, action.scope, action.key)),
    override: (state, action) => {
        if (!state.draft.snapshot.tree.has(action.scope) || !state.draft.snapshot.settings.has(action.key)) {
            return state;
        }
        const value = overrideValueOf(effectiveAt(state.draft, action.scope, action.key));
        return withDraft(state, setValue(state.draft, action.scope, action.key, value));
    },
    editItem: (state, action) => withDraft(state, action.edit(state.draft)),
    setScope: (state, action) => (state.draft.snapshot.tree.has(action.scope) && action.scope !== state.scope
        ? { ...state, scope: action.scope, touched: NO_TOUCHED }
        : state),
    visitStep: (state, action) => withMachine(state, visitStep(state.steps, action.step)),
    continueStep: (state, action) => {
        const next = continueStep<SettingIssue | ItemIssue>(state.steps, [...action.issues, ...action.itemIssues]);
        if (next.ok) {
            return { ...state, steps: next.value };
        }
        if (next.error.code !== 'blocked') {
            return state;
        }
        return { ...state, touched: new Set([...state.touched, ...action.issues.map((issue) => issue.key)]) };
    },
    skipStep: (state) => withMachine(state, skipStep(state.steps)),
    touch: (state, action) => (state.touched.has(action.key)
        ? state
        : { ...state, touched: new Set([...state.touched, action.key]) }),
    discardChange: (state, action) => ({ ...state, draft: discardChange(state.draft, action.ref) }),
    discardAll: (state) => ({ ...state, draft: reset(state.draft) }),
    saveStarted: (state) => ({ ...state, save: { status: 'saving' } }),
    saveSettled: (state, action) => {
        const draft = action.outcome.draft;
        // A scope deleted meanwhile is no longer in the snapshot; the default scope always is.
        const scope = draft.snapshot.tree.has(state.scope) ? state.scope : DEFAULT_SCOPE;
        return { ...state, draft, scope, save: settledStatus(action.outcome) };
    },
    saveCancelled: (state) => (state.save.status === 'saving' ? { ...state, save: { status: 'idle' } } : state),
};

/** Which actions may change the state while a save is in flight: only touching a field and settling the save. */
const ALLOWED_WHILE_SAVING = {
    set: false,
    inherit: false,
    override: false,
    editItem: false,
    setScope: false,
    visitStep: false,
    continueStep: false,
    skipStep: false,
    touch: true,
    discardChange: false,
    discardAll: false,
    saveStarted: false,
    saveSettled: true,
    saveCancelled: true,
} as const satisfies { readonly [K in keyof WizardActions]: boolean };

/** Whether the wizard holds still for a save in flight. */
export const isSaving = (state: WizardState): boolean => state.save.status === 'saving';

export function reduceWizard<K extends keyof WizardActions>(state: WizardState, action: WizardAction<K>): WizardState {
    if (isSaving(state) && !ALLOWED_WHILE_SAVING[action.type]) {
        return state;
    }
    const handler: (state: WizardState, action: WizardAction<K>) => WizardState = handlers[action.type];
    return handler(state, action);
}

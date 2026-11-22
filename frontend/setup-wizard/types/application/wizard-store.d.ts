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
import { type Draft, type ItemEditRefusal } from '../domain/draft.ts';
import type { DraftItem, FrameItem, ItemIssue } from '../domain/draft-item.ts';
import type { Result } from '../domain/result.ts';
import { type ReviewRef } from '../domain/review.ts';
import { type ScopeId } from '../domain/scope.ts';
import type { EditValue, SettingKey } from '../domain/setting.ts';
import type { WizardSnapshot } from '../domain/snapshot.ts';
import { type StepId, type StepMachine } from '../domain/steps.ts';
import type { SettingIssue } from '../domain/validation.ts';
import { type SaveOutcome, type SaveReport } from './save-all.ts';
export type FieldKey = SettingKey;
export type SaveStatus = {
    readonly status: 'idle';
} | {
    readonly status: 'saving';
}
/** Every row's change was stored. */
 | {
    readonly status: 'saved';
    readonly report: SaveReport;
}
/** Some rows' changes were not stored; they are still pending, each with its row's outcome. */
 | {
    readonly status: 'failed';
    readonly report: SaveReport;
};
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
export declare const itemEdit: <S, E>(item: DraftItem<S, E>, edit: E) => ItemEdit;
/** What a save that sent something settled into. */
export type SettledSave = Extract<SaveOutcome, {
    readonly kind: 'settled';
}>;
/** Payload per action type. */
export interface WizardActions {
    set: {
        readonly scope: ScopeId;
        readonly key: SettingKey;
        readonly value: EditValue;
    };
    inherit: {
        readonly scope: ScopeId;
        readonly key: SettingKey;
    };
    /** Give the scope its own value, starting from the one it inherits (a secret starts blank: it is never known here). */
    override: {
        readonly scope: ScopeId;
        readonly key: SettingKey;
    };
    editItem: {
        readonly edit: ItemEdit;
    };
    /** Switch the scope being edited; what was touched belongs to the old scope and is forgotten, the draft stays. */
    setScope: {
        readonly scope: ScopeId;
    };
    visitStep: {
        readonly step: StepId;
    };
    /**
     * Complete the current step unless issues hold it back: its settings' `issues` (whose fields are then shown as
     * touched) or the issues its draft items report on it.
     */
    continueStep: {
        readonly issues: readonly SettingIssue[];
        readonly itemIssues: readonly ItemIssue[];
    };
    skipStep: Readonly<Record<never, never>>;
    touch: {
        readonly key: FieldKey;
    };
    discardChange: {
        readonly ref: ReviewRef;
    };
    discardAll: Readonly<Record<never, never>>;
    saveStarted: Readonly<Record<never, never>>;
    /** The calls were made; the outcome's draft is the sent draft settled on every answer. */
    saveSettled: {
        readonly outcome: SettledSave;
    };
    /** The save ended with nothing to report (nothing was pending, or it was aborted before any answer): back to idle. */
    saveCancelled: Readonly<Record<never, never>>;
}
export type WizardAction<K extends keyof WizardActions = keyof WizardActions> = {
    [P in K]: {
        readonly type: P;
    } & WizardActions[P];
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
export declare function createWizardState(start: WizardStart): WizardState;
/** Whether the wizard holds still for a save in flight. */
export declare const isSaving: (state: WizardState) => boolean;
export declare function reduceWizard<K extends keyof WizardActions>(state: WizardState, action: WizardAction<K>): WizardState;

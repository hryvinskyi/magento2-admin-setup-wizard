/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import type { Draft } from '../../domain/draft.ts';
import type { DraftItemId, ItemIssue } from '../../domain/draft-item.ts';
import type { Scope } from '../../domain/scope.ts';
import type { SettingIssue } from '../../domain/validation.ts';
import { type RuntimeValue } from '../context.tsx';
import type { StepContribution } from '../steps.ts';
/** A step held back by a cause of either kind: its settings at one scope, or one of its draft items. */
export type StepBlocker = {
    readonly kind: 'settings';
    readonly step: StepContribution;
    /** The step's 1-based place in the wizard. */
    readonly number: number;
    readonly scope: Scope;
    readonly issues: readonly SettingIssue[];
} | {
    readonly kind: 'item';
    readonly step: StepContribution;
    readonly number: number;
    readonly item: DraftItemId;
    readonly issues: readonly ItemIssue[];
};
/** Every blocker of the draft: the setting blockers by scope, then the item blockers. */
export declare function saveBlockersOf(value: RuntimeValue, draft: Draft): readonly StepBlocker[];
export declare function useSaveBlockers(): readonly StepBlocker[];

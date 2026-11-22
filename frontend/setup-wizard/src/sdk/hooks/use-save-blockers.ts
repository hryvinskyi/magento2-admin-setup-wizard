/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * What holds Save all back: each placed step with setting issues at a scope that has pending changes, and each
 * pending draft item with issues on a step — with the step's place in the wizard, so the review can name them and
 * lead to each. An item without pending changes never holds the save back.
 */
import { useMemo } from 'preact/hooks';
import { itemBlockers, saveBlockers, type StepCheck } from '../../application/save-readiness.ts';
import type { Draft, DraftItemEntry } from '../../domain/draft.ts';
import type { DraftItemId, ItemIssue } from '../../domain/draft-item.ts';
import type { Scope } from '../../domain/scope.ts';
import type { StepId } from '../../domain/steps.ts';
import type { SettingIssue } from '../../domain/validation.ts';
import { useRuntimeValue, type RuntimeValue } from '../context.tsx';
import type { StepContribution } from '../steps.ts';
import { useWizard } from './use-wizard.ts';

/** A step held back by a cause of either kind: its settings at one scope, or one of its draft items. */
export type StepBlocker =
    | {
        readonly kind: 'settings';
        readonly step: StepContribution;
        /** The step's 1-based place in the wizard. */
        readonly number: number;
        readonly scope: Scope;
        readonly issues: readonly SettingIssue[];
    }
    | {
        readonly kind: 'item';
        readonly step: StepContribution;
        readonly number: number;
        readonly item: DraftItemId;
        readonly issues: readonly ItemIssue[];
    };

/** The placed step of an id with its 1-based place; none for a step that is not placed. */
function placed(steps: readonly StepContribution[], id: StepId): readonly [StepContribution, number][] {
    const index = steps.findIndex((step) => step.id === id);
    const step = steps[index];
    return step === undefined ? [] : [[step, index + 1]];
}

/** Every blocker of the draft: the setting blockers by scope, then the item blockers. */
export function saveBlockersOf(value: RuntimeValue, draft: Draft): readonly StepBlocker[] {
    const { runtime, steps, calls } = value;
    const checks: readonly StepCheck[] = steps.map((step) => ({
        id: step.id,
        issuesAt: (view) => calls.issues(step, view, runtime.requirements),
    }));
    const bySettings = saveBlockers(draft, checks).flatMap((blocker) => placed(steps, blocker.step)
        .map(([step, number]): StepBlocker => ({
            kind: 'settings',
            step,
            number,
            scope: draft.snapshot.tree.get(blocker.scope),
            issues: blocker.issues,
        })));
    const issuesOf = (entry: DraftItemEntry): readonly ItemIssue[] => entry.item.issues(entry.cell);
    const byItems = itemBlockers(draft, issuesOf).flatMap((blocker) => placed(steps, blocker.step)
        .map(([step, number]): StepBlocker => ({
            kind: 'item',
            step,
            number,
            item: blocker.item,
            issues: blocker.issues,
        })));
    return [...bySettings, ...byItems];
}

export function useSaveBlockers(): readonly StepBlocker[] {
    const value = useRuntimeValue();
    const { state } = useWizard();
    const draft = state.draft;
    return useMemo((): readonly StepBlocker[] => saveBlockersOf(value, draft), [value, draft]);
}

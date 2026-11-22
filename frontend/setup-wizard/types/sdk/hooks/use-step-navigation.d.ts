/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import { type Draft } from '../../domain/draft.ts';
import { type ItemIssue } from '../../domain/draft-item.ts';
import { type StepId, type StepProgress, type StepStatus } from '../../domain/steps.ts';
import type { SettingIssue } from '../../domain/validation.ts';
import type { SettingsView } from '../../domain/view.ts';
import type { Translator } from '../i18n/translator.ts';
import type { StepContribution, StepSummaryContext } from '../steps.ts';
export interface StepView {
    readonly step: StepContribution;
    /** 1-based position. */
    readonly number: number;
    readonly status: StepStatus;
    /** What the step recorded: still to do, completed, or skipped. */
    readonly progress: StepProgress;
    /** Whether the step needs a look; true for the current step too when it does. */
    readonly attention: boolean;
    /** One line of what the step is set to, or null while there is nothing to sum up. */
    readonly summary: string | null;
}
export interface StepNavigation {
    readonly steps: readonly StepView[];
    readonly current: StepView;
    /** Steps completed or skipped. */
    readonly completed: number;
    readonly isFirst: boolean;
    readonly isLast: boolean;
    /** What holds the current step's Continue back through its settings. */
    readonly issues: readonly SettingIssue[];
    /** What holds the current step's Continue back through its draft items. */
    readonly itemIssues: readonly ItemIssue[];
    visit(step: StepId): void;
    back(): void;
    /** Completes the current step and moves on; held back, it stays and shows the setting issues on their fields. */
    continue(): void;
    /** Leaves the current step unset and moves on. */
    skip(): void;
}
/** What a step's summary and attention check read, over one draft at one scope. */
export declare function summaryContext(view: SettingsView, t: Translator, draft: Draft): StepSummaryContext;
/** @throws Error when the store's current step is not a placed step (the provider never lets that happen) */
export declare function useStepNavigation(): StepNavigation;

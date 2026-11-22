/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
/**
 * Asking a step what it contributes besides its component — its summary line, whether it needs attention, what
 * holds it back — without letting one broken step take the stepper, the footer or the other steps down. A call that
 * throws is reported to the log once per step and question, and answers as if nothing had been said: no summary, no
 * attention, no issues (the server checks every value again when it saves). A draft item is asked through the guard
 * it is registered behind.
 */
import type { Logger } from '../application/ports.ts';
import { type RequirementRegistry, type SettingIssue } from '../domain/validation.ts';
import type { SettingsView } from '../domain/view.ts';
import type { StepContribution, StepSummaryContext } from './steps.ts';
export interface StepCalls {
    /** The step's summary line; null when it has none, or its summary failed. */
    summary(step: StepContribution, context: StepSummaryContext): string | null;
    /** Whether the step's own check flags it; false when it has none, or the check failed. */
    attention(step: StepContribution, context: StepSummaryContext): boolean;
    /** What holds the step back in the view: its own check, or the issues of the settings it owns. */
    issues(step: StepContribution, view: SettingsView, requirements: RequirementRegistry): readonly SettingIssue[];
}
export declare function createStepCalls(logger: Logger): StepCalls;

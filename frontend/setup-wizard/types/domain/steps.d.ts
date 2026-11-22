/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
/**
 * The wizard's step state machine. Step ids are an open set registered at run time, so this module names no step;
 * the order comes from whoever registered the steps.
 *
 * A step records its progress (`todo`, `done`, `skipped`). What a person sees adds two live states: `current` for
 * the step on screen, and `attention` for a step whose fields or warnings currently need a look. Attention is
 * derived on every render rather than stored, because a fix made elsewhere (another step, another scope) must
 * clear it without anyone visiting the step again.
 */
import type { Brand } from '@hryvinskyi/admin-ui';
import { type Result } from './result.ts';
export type StepId = Brand<string, 'StepId'>;
export declare const isStepId: (raw: string) => raw is StepId;
export declare function parseStepId(raw: string): StepId | null;
/** For ids the code itself spells; throws on a malformed one. */
export declare function requireStepId(raw: string): StepId;
export type StepProgress = 'todo' | 'done' | 'skipped';
export type StepStatus = 'todo' | 'current' | 'done' | 'attention' | 'skipped';
export type StepEvent = 'visit' | 'continue' | 'skip';
/**
 * What each event does to the progress of the step being left. Visiting another step keeps what the step had;
 * continuing completes it; skipping records that the person chose not to set it up.
 */
export declare const STEP_TRANSITIONS: {
    readonly visit: {
        readonly todo: 'todo';
        readonly done: 'done';
        readonly skipped: 'skipped';
    };
    readonly continue: {
        readonly todo: 'done';
        readonly done: 'done';
        readonly skipped: 'done';
    };
    readonly skip: {
        readonly todo: 'skipped';
        readonly done: 'skipped';
        readonly skipped: 'skipped';
    };
};
export interface StepMachine {
    readonly order: readonly StepId[];
    readonly current: StepId;
    readonly progress: ReadonlyMap<StepId, StepProgress>;
}
export type StepRefusal<I = never> = {
    readonly code: 'empty';
} | {
    readonly code: 'duplicate';
    readonly step: StepId;
} | {
    readonly code: 'unknown_step';
    readonly step: StepId;
} | {
    readonly code: 'last_step';
} | {
    readonly code: 'blocked';
    readonly issues: readonly I[];
};
/** Every step starts `todo`; the first one (or `start`) is current. */
export declare function createStepMachine(order: readonly StepId[], start?: StepId): Result<StepMachine, StepRefusal>;
/** Jump to any registered step, as the stepper does. */
export declare function visitStep(machine: StepMachine, target: StepId): Result<StepMachine, StepRefusal>;
/**
 * Complete the current step and move to the next. Refused while the step has issues: the caller marks the
 * fields those issues name as touched, so the person sees why.
 */
export declare function continueStep<I>(machine: StepMachine, issues: readonly I[]): Result<StepMachine, StepRefusal<I>>;
/** Leave the current step without setting it up and move to the next. */
export declare function skipStep(machine: StepMachine): Result<StepMachine, StepRefusal>;
/** What the stepper shows for a step: current wins, then attention, then its recorded progress. */
export declare function statusOf(machine: StepMachine, step: StepId, needsAttention: boolean): StepStatus;
/** Steps done or skipped: the progress bar's count. */
export declare function completedCount(machine: StepMachine): number;

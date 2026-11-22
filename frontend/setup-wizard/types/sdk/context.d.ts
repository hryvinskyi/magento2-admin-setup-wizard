/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
/**
 * The two contexts every wizard hook reads, split by how often they change: the page's runtime (ports, wording,
 * registries, the ordered steps — fixed for the life of the page) and the store (the wizard state, changing on
 * every edit).
 *
 * The shell and every step plug-in must read the very same context objects, which is why they exist only in the
 * SDK's bundle and are reached only through its bare specifier.
 */
import { type ComponentChildren, type JSX } from 'preact';
import { type WizardAction, type WizardState } from '../application/wizard-store.ts';
import type { StepId } from '../domain/steps.ts';
import type { WizardRuntime } from './runtime.ts';
import { type StepCalls } from './step-calls.ts';
import type { StepContribution } from './steps.ts';
export interface RuntimeValue {
    readonly runtime: WizardRuntime;
    /** The placed steps, in wizard order, the closing steps last. */
    readonly steps: readonly StepContribution[];
    /** Asks the steps and items for their summaries and checks, keeping one broken part from breaking the rest. */
    readonly calls: StepCalls;
}
export interface StoreValue {
    /** The state this render shows. */
    readonly state: WizardState;
    readonly dispatch: (action: WizardAction) => void;
    /**
     * The state once every action dispatched so far applies, before the next render shows it: what an event handler
     * that acts twice in one turn decides on.
     */
    readonly latest: () => WizardState;
}
export interface WizardProviderProps {
    readonly runtime: WizardRuntime;
    /** The step shown first; left out, the first placed step. */
    readonly initialStep?: StepId;
    readonly children?: ComponentChildren;
}
/**
 * Provides the runtime and a store started from the page configuration: its stored snapshot with the registered draft
 * items, its initial scope and the steps placed so far (registration is over once the wizard renders).
 *
 * @throws RangeError when no step could be placed, or the initial step is not one of them
 */
export declare function WizardProvider({ runtime, initialStep, children }: WizardProviderProps): JSX.Element;
/** @throws Error outside a WizardProvider */
export declare function useRuntimeValue(): RuntimeValue;
/** @throws Error outside a WizardProvider */
export declare function useStoreValue(): StoreValue;

/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The steps of the wizard, as the shell and the step plug-ins register them. The set is open: the shell's own steps
 * and every plug-in's register into the one registry the composition root created.
 *
 * The shell's closing steps (the review, where everything is saved) are known when the registry is made and always
 * come last, in the order given, after every registered step. Their ids cannot be registered again, and a step that
 * anchors after one of them is not placed: nothing may follow the closing steps.
 */
import type { ComponentType } from 'preact';
import { orderSteps, type StepOrder } from '../application/step-order.ts';
import type { DraftItem } from '../domain/draft-item.ts';
import type { StepId } from '../domain/steps.ts';
import type { RequirementRegistry, SettingIssue } from '../domain/validation.ts';
import type { SettingsView } from '../domain/view.ts';
import type { Translator } from './i18n/translator.ts';

/** What a step's summary and attention check read. */
export interface StepSummaryContext {
    /** The draft's settings at the current scope. */
    readonly view: SettingsView;
    readonly t: Translator;
    /**
     * The state of one draft item in the current draft, read through the item that sealed it.
     *
     * @throws UnknownDraftItemError when the page holds no such item
     */
    itemState<S, E>(item: DraftItem<S, E>): S;
}

export interface StepContribution {
    readonly id: StepId;
    /** The step this one follows; left out, the step follows the steps registered before it. */
    readonly after?: StepId;
    /** The name of the glyph the shell draws in the stepper. */
    readonly icon: string;
    /** The phrase key of the step's title. */
    readonly title: string;
    /** The phrase key of the line under the title; left out, the step has none. */
    readonly intro?: string;
    /** Whether the step offers "Skip this step": for optional steps the rest of the setup works without. */
    readonly skippable?: boolean;
    /** Rendered while the step is current; reads everything through the SDK's hooks. */
    readonly component: ComponentType;
    /** One line of translated text describing what the step is set to, for overviews. */
    readonly summary?: (context: StepSummaryContext) => string;
    /** What holds Continue back. Left out: every issue of an editable setting this step owns. */
    readonly issues?: (view: SettingsView, requirements: RequirementRegistry) => readonly SettingIssue[];
    /**
     * Whether the step needs a look for a reason other than its issues (a warning it shows). The stepper marks such a
     * step "Needs attention".
     */
    readonly attention?: (context: StepSummaryContext) => boolean;
    /**
     * For a step whose summary or attention also reads state of its own (a test's outcome): calls the listener
     * whenever that state changes, so the stepper reads them again. Returns the unsubscribe.
     */
    readonly subscribe?: (listener: () => void) => () => void;
}

/** One of the shell's closing steps: placed after every other step, so it anchors after none. */
export type ClosingStep = Omit<StepContribution, 'after'>;

/** Two steps with one id: the page could only show one of them, so registration fails loudly. */
export class StepTakenError extends Error {
    readonly stepId: StepId;

    constructor(stepId: StepId) {
        super(`A step with id ${stepId} is already registered, or is one of the shell's closing steps`);
        this.name = 'StepTakenError';
        this.stepId = stepId;
    }
}

export interface StepRegistry {
    /** @throws StepTakenError for an id registered before or held by a closing step */
    register(step: StepContribution): void;
    /** Whether the id is registered or held by a closing step. */
    has(id: StepId): boolean;
    isClosing(id: StepId): boolean;
    /** The steps in wizard order, the closing steps last, and the steps whose anchor never appeared. */
    ordered(): StepOrder<StepContribution>;
}

/** @throws StepTakenError when two closing steps share an id */
export function createStepRegistry(closing: readonly ClosingStep[] = []): StepRegistry {
    const closingIds = new Set<StepId>();
    for (const step of closing) {
        if (closingIds.has(step.id)) {
            throw new StepTakenError(step.id);
        }
        closingIds.add(step.id);
    }
    const last: readonly StepContribution[] = Object.freeze([...closing]);
    const steps: StepContribution[] = [];
    const has = (id: StepId): boolean => closingIds.has(id) || steps.some((step) => step.id === id);
    return Object.freeze({
        register: (step: StepContribution): void => {
            if (has(step.id)) {
                throw new StepTakenError(step.id);
            }
            steps.push(step);
        },
        has,
        isClosing: (id: StepId): boolean => closingIds.has(id),
        ordered: (): StepOrder<StepContribution> => {
            const order = orderSteps(steps);
            return { placed: [...order.placed, ...last], unplaced: order.unplaced };
        },
    });
}

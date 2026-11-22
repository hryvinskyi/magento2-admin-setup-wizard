/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The page-wide pieces a component may read: wording, which wizard the page shows, a plug-in's data, the JSON client,
 * the log and the page's fault log, and the steps in order with what holds each back.
 */
import { useCallback, useMemo } from 'preact/hooks';
import type { Logger } from '../../application/ports.ts';
import type { JsonClient } from '@hryvinskyi/admin-ui';
import type { WizardIdentity } from '../../adapters/page-config.ts';
import type { ItemIssue } from '../../domain/draft-item.ts';
import type { SettingIssue } from '../../domain/validation.ts';
import type { SettingsView } from '../../domain/view.ts';
import { useRuntimeValue } from '../context.tsx';
import type { FaultLog } from '../faults.ts';
import type { Translator } from '../i18n/translator.ts';
import type { StepContribution } from '../steps.ts';
import { useWizard } from './use-wizard.ts';

/** Wording: `t`, `tn`, `n`, `list` and `issue` over the phrases the server sent. */
export function useT(): Translator {
    return useRuntimeValue().runtime.translator;
}

/** Which wizard the page shows: its id, translated title, glyph name and reach, as the page configuration says. */
export function useWizardIdentity(): WizardIdentity {
    return useRuntimeValue().runtime.config.wizard;
}

/** The data the server sent for one plug-in, unparsed: the plug-in parses its own data. */
export function useExtensionData(pluginId: string): unknown {
    return useRuntimeValue().runtime.config.extensions.get(pluginId);
}

/** The JSON client with the wizard's request rules (form key, AJAX marker, deadline, error kinds). */
export function useJsonClient(): JsonClient {
    return useRuntimeValue().runtime.client;
}

/** Where details for developers go (a failed answer's shape, a step that broke); a person never reads them. */
export function useLogger(): Logger {
    return useRuntimeValue().runtime.logger;
}

/**
 * The page's fault log: logs a fault of a contributed part once for the page (a call that throws, an answer the
 * frame cannot use), however often the part is asked.
 */
export function useFaultLog(): FaultLog {
    return useRuntimeValue().runtime.faults;
}

export interface StepsBinding {
    /** The placed steps, in wizard order. */
    readonly steps: readonly StepContribution[];
    /** What currently holds a step's Continue back through its settings, at the current scope. */
    issuesOf(step: StepContribution): readonly SettingIssue[];
    /** What holds a step back through its settings in another view (another scope). */
    issuesAt(step: StepContribution, view: SettingsView): readonly SettingIssue[];
    /** The issues the draft items report on a step, pending or not: they hold its Continue back wherever it stands. */
    itemIssuesOf(step: StepContribution): readonly ItemIssue[];
}

export function useSteps(): StepsBinding {
    const { runtime, steps, calls } = useRuntimeValue();
    const { state, view } = useWizard();
    const draft = state.draft;
    const issuesAt = useCallback(
        (step: StepContribution, at: SettingsView): readonly SettingIssue[] =>
            calls.issues(step, at, runtime.requirements),
        [calls, runtime],
    );
    const issuesOf = useCallback(
        (step: StepContribution): readonly SettingIssue[] => issuesAt(step, view),
        [issuesAt, view],
    );
    const itemIssues = useMemo(
        (): readonly ItemIssue[] => [...draft.items.values()].flatMap((entry) => entry.item.issues(entry.cell)),
        [draft],
    );
    const itemIssuesOf = useCallback(
        (step: StepContribution): readonly ItemIssue[] => itemIssues.filter((issue) => issue.step === step.id),
        [itemIssues],
    );
    return { steps, issuesOf, issuesAt, itemIssuesOf };
}

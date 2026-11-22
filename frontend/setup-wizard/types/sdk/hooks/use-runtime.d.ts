/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import type { Logger } from '../../application/ports.ts';
import type { JsonClient } from '@hryvinskyi/admin-ui';
import type { WizardIdentity } from '../../adapters/page-config.ts';
import type { ItemIssue } from '../../domain/draft-item.ts';
import type { SettingIssue } from '../../domain/validation.ts';
import type { SettingsView } from '../../domain/view.ts';
import type { FaultLog } from '../faults.ts';
import type { Translator } from '../i18n/translator.ts';
import type { StepContribution } from '../steps.ts';
/** Wording: `t`, `tn`, `n`, `list` and `issue` over the phrases the server sent. */
export declare function useT(): Translator;
/** Which wizard the page shows: its id, translated title, glyph name and reach, as the page configuration says. */
export declare function useWizardIdentity(): WizardIdentity;
/** The data the server sent for one plug-in, unparsed: the plug-in parses its own data. */
export declare function useExtensionData(pluginId: string): unknown;
/** The JSON client with the wizard's request rules (form key, AJAX marker, deadline, error kinds). */
export declare function useJsonClient(): JsonClient;
/** Where details for developers go (a failed answer's shape, a step that broke); a person never reads them. */
export declare function useLogger(): Logger;
/**
 * The page's fault log: logs a fault of a contributed part once for the page (a call that throws, an answer the
 * frame cannot use), however often the part is asked.
 */
export declare function useFaultLog(): FaultLog;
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
export declare function useSteps(): StepsBinding;

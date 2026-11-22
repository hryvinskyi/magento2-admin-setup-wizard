/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * A wizard runtime for tests: a page configuration parsed as the page parses it, fake ports, and steps (by default
 * three empty ones, one per step the fixture's settings name). A phrase the configuration lacks fails the test.
 * Everything shared is reached through the SDK's bare specifier, as the shell reaches it.
 */
import type { ComponentChildren, JSX } from 'preact';
import { KitProvider } from '@hryvinskyi/admin-ui';
import {
    applyPlugin,
    createWizardRuntime,
    parsePageConfig,
    requireStepId,
    WizardProvider,
    type ClosingStep,
    type Fetch,
    type ItemTransports,
    type Logger,
    type Navigator,
    type PluginRegister,
    type SettingsGateway,
    type StepContribution,
    type StepId,
    type WirePageConfig,
    type WizardRuntime,
} from '@hryvinskyi/admin-setup-wizard';
import { recordingLogger, recordingNavigator } from './fakes.ts';
import { multiScopePageConfig } from './fixtures/page-config.ts';
import { testKit } from './kit.ts';

export interface TestRuntimeOptions {
    readonly fetch?: Fetch;
    readonly settings?: SettingsGateway;
    readonly itemTransports?: ItemTransports;
    readonly navigator?: Navigator;
    readonly logger?: Logger;
    readonly steps?: readonly StepContribution[];
    readonly closing?: readonly ClosingStep[];
    /** Applied after the steps, as the page applies plug-ins. */
    readonly plugins?: readonly PluginRegister[];
    /** Records every phrase the wizard looks up, and every one it lacks, instead of failing on a missing one. */
    readonly phraseLog?: PhraseLog;
}

/** The phrases a wizard looked up, and the keys it asked for that the configuration lacks. */
export interface PhraseLog {
    readonly asked: Set<string>;
    readonly missing: Set<string>;
}

export const phraseLog = (): PhraseLog => ({ asked: new Set(), missing: new Set() });

/** The page's phrases, recording each key whose text is read. */
class RecordedPhrases extends Map<string, string> {
    private readonly log: PhraseLog;

    constructor(phrases: ReadonlyMap<string, string>, log: PhraseLog) {
        super(phrases);
        this.log = log;
    }

    override get(key: string): string | undefined {
        this.log.asked.add(key);
        return super.get(key);
    }
}

const Empty = (): null => null;

export const stepNamed = (id: string, after?: string): StepContribution => ({
    id: requireStepId(id),
    ...(after === undefined ? {} : { after: requireStepId(after) }),
    icon: 'tune',
    title: `step.${id}.title`,
    component: Empty,
});

export const DEFAULT_STEPS: readonly StepContribution[] = [
    stepNamed('basics'),
    stepNamed('display'),
    stepNamed('remote'),
];

const offline: Fetch = () => Promise.reject(new Error('This test talks to fake ports, never to the network'));

export function createTestRuntime(
    config: WirePageConfig = multiScopePageConfig,
    options: TestRuntimeOptions = {},
): WizardRuntime {
    const parsed = parsePageConfig(config);
    const log = options.phraseLog;
    const page = log === undefined ? parsed : { ...parsed, phrases: new RecordedPhrases(parsed.phrases, log) };
    const runtime = createWizardRuntime(page, {
        fetch: options.fetch ?? offline,
        baseUrl: 'https://admin.test/',
        navigator: options.navigator ?? recordingNavigator(),
        logger: options.logger ?? recordingLogger(),
        ...(options.settings === undefined ? {} : { settings: options.settings }),
        ...(options.itemTransports === undefined ? {} : { itemTransports: options.itemTransports }),
        ...(options.closing === undefined ? {} : { closing: options.closing }),
        onMissingPhrase: (key: string): void => {
            if (log === undefined) {
                throw new Error(`Missing phrase: ${key}`);
            }
            log.missing.add(key);
        },
    });
    (options.steps ?? DEFAULT_STEPS).forEach((step) => runtime.sdk.registerStep(step));
    (options.plugins ?? []).forEach((register) => applyPlugin(runtime, register));
    return runtime;
}

/**
 * A Testing Library wrapper providing the runtime, opened on `step` when given, inside the kit the island start
 * provides on the page.
 */
export function providerFor(
    runtime: WizardRuntime,
    step?: StepId,
): (props: { readonly children?: ComponentChildren }) => JSX.Element {
    const start = step === undefined ? {} : { initialStep: step };
    const kit = testKit();
    return ({ children }) => (
        <KitProvider kit={kit}>
            <WizardProvider runtime={runtime} {...start}>{children}</WizardProvider>
        </KitProvider>
    );
}

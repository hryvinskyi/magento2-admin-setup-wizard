/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The shell for tests: the frame's app with its review as the closing step, inside the provider, over a test runtime
 * (fake ports, the given steps and plug-ins). A phrase the configuration lacks fails the test.
 */
import { render } from '@testing-library/preact';
import type { StepId, WirePageConfig, WizardRuntime } from '@hryvinskyi/admin-setup-wizard';
import { App } from '../shell/App.tsx';
import { REVIEW_STEP } from '../shell/review/ReviewStep.tsx';
import { recordingLogger, recordingNavigator, type RecordingLogger, type RecordingNavigator } from './fakes.ts';
import { multiScopePageConfig } from './fixtures/page-config.ts';
import { createTestRuntime, providerFor, type TestRuntimeOptions } from './wizard-harness.tsx';

export interface ShellOptions extends Omit<TestRuntimeOptions, 'logger' | 'navigator' | 'closing'> {
    readonly logger?: RecordingLogger;
    readonly navigator?: RecordingNavigator;
    /** The step shown first; left out, the first placed step. */
    readonly step?: StepId;
}

export interface RenderedShell {
    readonly runtime: WizardRuntime;
    readonly logger: RecordingLogger;
    readonly navigator: RecordingNavigator;
}

export function renderShell(config: WirePageConfig = multiScopePageConfig, options: ShellOptions = {}): RenderedShell {
    const logger = options.logger ?? recordingLogger();
    const navigator = options.navigator ?? recordingNavigator();
    const { step, ...rest } = options;
    const runtime = createTestRuntime(config, { ...rest, logger, navigator, closing: [REVIEW_STEP] });
    render(<App />, { wrapper: providerFor(runtime, step) });
    return { runtime, logger, navigator };
}

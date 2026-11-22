/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * Starting a wizard on markup shaped like the page the admin page host prints (the root with its failure text, the
 * loading line, the island's document inside the root, its page part the canonical page configuration), through the
 * kit's island start, with a test shell and plug-in modules the test hands the loader.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { waitFor } from '@testing-library/preact';
import type { JSX } from 'preact';
import {
    requireSettingKey,
    requireStepId,
    useDraftItem,
    useSetting,
    type ClosingStep,
    type PluginRegister,
} from '@hryvinskyi/admin-setup-wizard';
import { startWizard, type BootDependencies } from './boot.tsx';
import { rowsItem } from './test/fake-items.ts';
import { recordingLogger, recordingNavigator, settle, type RecordingLogger } from './test/fakes.ts';
import { itemId } from './test/fixtures/ids.ts';
import { contractPageConfig } from './test/fixtures/page-config.ts';
import { withField } from './test/fixtures/wire-state.ts';
import { TestShell } from './test/test-shell.tsx';

afterEach(() => {
    document.body.replaceChildren();
});

const TEST_ITEM = rowsItem(itemId('test_item'));

/** The plug-in's step: the store name at the current scope, and how many rows its item holds. */
function IdentityStep(): JSX.Element {
    const name = useSetting(requireSettingKey('store_name'));
    const rows = useDraftItem(TEST_ITEM);
    return <p data-testid="identity">{`${String(name.value)} · ${rows.state.stored.size}`}</p>;
}

const identityPlugin: PluginRegister = (sdk) => {
    sdk.registerStep({
        id: requireStepId('identity'),
        icon: 'store',
        title: 'test.step.title',
        component: IdentityStep,
    });
    sdk.registerDraftItem(TEST_ITEM);
};

const REVIEW: ClosingStep = {
    id: requireStepId('review'),
    icon: 'check',
    title: 'step.review.title',
    component: () => null,
};

/** The canonical configuration, with a phrase for the closing step and `plugins` in place of its own. */
function configWith(plugins: readonly { readonly id: string; readonly module: string }[]): unknown {
    const named = withField(contractPageConfig(), ['phrases', 'step.review.title'], 'step.review.title');
    return withField(named, ['plugins'], plugins);
}

const IDENTITY = { id: 'test_plugin', module: '@test/wizard-plugin' };

/**
 * The page the host prints: the root with its failure text, the loading line, and the island's document inside — the
 * kit's part (the locale; no kit component is drawn here, so no kit phrase) and the page part, `config`. A string is
 * printed as the document as it is.
 */
function page(config: unknown, failedText = 'frame.failed'): HTMLElement {
    const root = document.createElement('div');
    root.setAttribute('data-role', 'admin-setup-wizard');
    root.className = 'hui admin-setup-wizard';
    root.setAttribute('data-failed-text', failedText);
    const loading = document.createElement('p');
    loading.className = 'hui-island__loading';
    loading.setAttribute('data-role', 'admin-setup-wizard-loading');
    loading.setAttribute('role', 'status');
    loading.textContent = 'frame.loading';
    const script = document.createElement('script');
    script.type = 'application/json';
    script.setAttribute('data-role', 'admin-setup-wizard-config');
    script.textContent = typeof config === 'string'
        ? config
        : JSON.stringify({ kit: { locale: 'en_US', phrases: {} }, page: config });
    root.append(loading, script);
    document.body.append(root);
    return root;
}

interface Booted {
    readonly dependencies: BootDependencies;
    readonly logger: RecordingLogger;
    readonly imported: string[];
}

function boot(
    modules: Readonly<Record<string, () => Promise<unknown>>>,
    closing: readonly ClosingStep[] = [REVIEW],
): Booted {
    const logger = recordingLogger();
    const imported: string[] = [];
    return {
        logger,
        imported,
        dependencies: {
            App: TestShell,
            builtIns: [],
            closing,
            importModule: (specifier) => {
                imported.push(specifier);
                const load = modules[specifier];
                return load === undefined ? Promise.reject(new Error(`Cannot find module ${specifier}`)) : load();
            },
            fetch: () => Promise.reject(new Error('no network in tests')),
            navigator: recordingNavigator(),
            logger,
        },
    };
}

const loads = (register: unknown) => (): Promise<unknown> => Promise.resolve({ default: register });

const stepTitles = (root: HTMLElement): readonly string[] =>
    [...root.querySelectorAll('nav button')].map((button) => button.textContent ?? '');

const messages = (logger: RecordingLogger): readonly string[] => logger.errors.map((entry) => entry.message);

const loadingLine = (root: HTMLElement): string | null | undefined =>
    root.querySelector('[data-role="admin-setup-wizard-loading"]')?.textContent;

describe('starting the wizard', () => {
    it('renders a plug-in step reading the setting and the draft item the configuration holds', async () => {
        const root = page(configWith([IDENTITY]));
        const { dependencies, logger } = boot({ [IDENTITY.module]: loads(identityPlugin) });
        startWizard(dependencies);
        await waitFor(() => assert.ok(root.querySelector('[data-testid="identity"]')));

        assert.equal(root.querySelector('[data-testid="identity"]')?.textContent, 'Test Shop · 1');
        assert.deepEqual(stepTitles(root), ['Store identity', 'step.review.title'], 'the closing step comes last');
        assert.equal(root.querySelector('[data-role="admin-setup-wizard-loading"]'), null, 'the loading line is gone');
        assert.equal(root.querySelector('script'), null, 'so is the document, once read');
        assert.deepEqual(logger.errors, []);
    });

    it('shows the printed loading line until its plug-ins have loaded', async () => {
        const root = page(configWith([IDENTITY]));
        let release: () => void = () => undefined;
        const held = new Promise<unknown>((resolve) => {
            release = () => resolve({ default: identityPlugin });
        });
        const { dependencies } = boot({ [IDENTITY.module]: () => held });
        startWizard(dependencies);
        await settle();

        assert.equal(loadingLine(root), 'frame.loading');
        assert.equal(root.querySelector('section'), null, 'no shell before the plug-ins are in');
        release();
        await waitFor(() => assert.ok(root.querySelector('[data-testid="identity"]')));
        assert.equal(loadingLine(root), undefined);
    });

    it('mounts each root once, however often it is started', async () => {
        const root = page(configWith([IDENTITY]));
        const { dependencies, imported } = boot({ [IDENTITY.module]: loads(identityPlugin) });
        startWizard(dependencies);
        startWizard(dependencies);
        await waitFor(() => assert.ok(root.querySelector('[data-testid="identity"]')));
        startWizard(dependencies);
        await settle();

        assert.equal(root.querySelectorAll('section').length, 1);
        assert.deepEqual(imported, [IDENTITY.module]);
    });

    it('waits for the document when it is still loading', async () => {
        const root = page(configWith([IDENTITY]));
        const { dependencies } = boot({ [IDENTITY.module]: loads(identityPlugin) });
        Object.defineProperty(document, 'readyState', { value: 'loading', configurable: true });
        try {
            startWizard(dependencies);
            await settle();
            assert.equal(root.querySelector('section'), null, 'nothing before the document has loaded');
            document.dispatchEvent(new Event('DOMContentLoaded'));
        } finally {
            Reflect.deleteProperty(document, 'readyState');
        }
        await waitFor(() => assert.ok(root.querySelector('[data-testid="identity"]')));
    });

    it('leaves out whole each plug-in that fails to load, exports nothing to call or cannot register', async () => {
        const root = page(configWith([
            { id: 'broken', module: '@test/broken' },
            { id: 'empty', module: '@test/empty' },
            { id: 'sliceless', module: '@test/sliceless' },
            IDENTITY,
        ]));
        const sliceless: PluginRegister = (sdk) => {
            sdk.registerStep({
                id: requireStepId('extra'),
                icon: 'tune',
                title: 'test.step.intro',
                component: () => null,
            });
            sdk.registerDraftItem(rowsItem(itemId('absent_item')));
        };
        const { dependencies, logger } = boot({
            '@test/empty': loads('not a function'),
            '@test/sliceless': loads(sliceless),
            [IDENTITY.module]: loads(identityPlugin),
        });
        startWizard(dependencies);
        await waitFor(() => assert.ok(root.querySelector('[data-testid="identity"]')));

        assert.equal(root.querySelector('[data-testid="identity"]')?.textContent, 'Test Shop · 1');
        assert.deepEqual(stepTitles(root), ['Store identity', 'step.review.title'], 'nothing of a failed plug-in');
        assert.deepEqual(messages(logger), [
            'The wizard plug-in broken (@test/broken) could not be loaded',
            'The wizard plug-in empty (@test/empty) exports no register function',
            'The wizard plug-in sliceless (@test/sliceless) could not register',
        ]);
        const detail = logger.errors[2]?.detail;
        assert.ok(detail instanceof Error && detail.name === 'MissingItemSliceError', 'the log says why');
    });

    it('starts without a plug-in that has not loaded by the deadline, and logs it', async () => {
        const root = page(configWith([{ id: 'stuck', module: '@test/stuck' }, IDENTITY]));
        const { dependencies, logger } = boot({
            '@test/stuck': () => new Promise<unknown>(() => undefined),
            [IDENTITY.module]: loads(identityPlugin),
        });
        startWizard({ ...dependencies, pluginDeadlineMs: 20 });
        await waitFor(() => assert.ok(root.querySelector('[data-testid="identity"]')));

        assert.equal(root.querySelector('[data-testid="identity"]')?.textContent, 'Test Shop · 1');
        assert.deepEqual(messages(logger), ['The wizard plug-in stuck (@test/stuck) could not be loaded']);
        const detail = logger.errors[0]?.detail;
        assert.ok(detail instanceof Error && detail.name === 'PluginDeadlineError', 'the log says it was the deadline');
    });

    it('logs a plug-in step that anchors after a closing step, and places the rest', async () => {
        const root = page(configWith([IDENTITY, { id: 'late', module: '@test/late' }]));
        const late: PluginRegister = (sdk) => {
            sdk.registerStep({
                id: requireStepId('late'),
                after: requireStepId('review'),
                icon: 'tune',
                title: 'test.step.intro',
                component: () => null,
            });
        };
        const { dependencies, logger } = boot({ [IDENTITY.module]: loads(identityPlugin), '@test/late': loads(late) });
        startWizard(dependencies);
        await waitFor(() => assert.ok(root.querySelector('[data-testid="identity"]')));

        assert.deepEqual(stepTitles(root), ['Store identity', 'step.review.title']);
        assert.deepEqual(messages(logger), ['The wizard step late follows review, which is not there']);
    });

    it('shows the failure text and logs the path when the page configuration cannot be read', async () => {
        const root = page(withField(contractPageConfig(), ['formKey'], 42), 'The wizard could not be loaded.');
        const { dependencies, logger, imported } = boot({});
        startWizard(dependencies);
        await waitFor(() => assert.equal(loadingLine(root), 'The wizard could not be loaded.'));

        assert.deepEqual(messages(logger), ['The wizard page configuration could not be read at $.formKey']);
        assert.deepEqual(imported, [], 'no plug-in is loaded for a page that cannot be read');
    });

    it('shows the failure text when the document is not JSON', async () => {
        const root = page('{not json');
        const { dependencies, logger } = boot({});
        startWizard(dependencies);
        await waitFor(() => assert.equal(loadingLine(root), 'frame.failed'));

        assert.deepEqual(messages(logger), ['The admin-setup-wizard island document could not be read']);
    });

    it('does not start when no step but the closing ones could be placed', async () => {
        const root = page(configWith([]));
        const { dependencies, logger } = boot({});
        startWizard(dependencies);
        await waitFor(() => assert.equal(loadingLine(root), 'frame.failed'));

        assert.equal(root.querySelector('section'), null);
        assert.deepEqual(messages(logger), ['The wizard could not start']);
    });
});

/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parsePageConfig } from '../adapters/page-config.ts';
import { createDraft } from '../domain/draft.ts';
import { viewOf } from '../domain/view.ts';
import { rowsItem } from '../test/fake-items.ts';
import { recordingLogger, recordingNavigator } from '../test/fakes.ts';
import { itemId, key, scope } from '../test/fixtures/ids.ts';
import { multiScopePageConfig, pageConfigOf } from '../test/fixtures/page-config.ts';
import { multiScopeState } from '../test/fixtures/wire-state.ts';
import { stepNamed } from '../test/wizard-harness.tsx';
import { applyPlugin, createWizardRuntime, type PluginRegister, type WizardRuntime } from './runtime.ts';
import type { ClosingStep } from './steps.ts';

const config = parsePageConfig(pageConfigOf(multiScopeState, { extensions: { sample: { limit: 3 } } }));
const view = viewOf(createDraft(config.state), scope('website:1'));
const review: ClosingStep = stepNamed('review');

function runtime(logger = recordingLogger(), closing: readonly ClosingStep[] = [review]): WizardRuntime {
    return createWizardRuntime(config, {
        fetch: () => Promise.reject(new Error('no network in tests')),
        baseUrl: 'https://admin.test/',
        navigator: recordingNavigator(),
        logger,
        closing,
    });
}

const errorNamed = (name: string) => (error: unknown): boolean => error instanceof Error && error.name === name;

/** Everything a plug-in that fails contributes: none of its steps, rules or items. */
function assertNothingFrom(target: WizardRuntime): void {
    assert.equal(target.steps.has(stepNamed('sample').id), false, 'no step');
    assert.equal(target.requirements.isRequired(key('shop_name'), view), false, 'no rule');
    assert.deepEqual(target.items.list(), [], 'no item');
}

/** A plug-in registering one step, one rule and one item before `then` runs. */
const plugin = (then: PluginRegister = () => undefined): PluginRegister => (sdk) => {
    sdk.registerStep(stepNamed('sample'));
    sdk.registerRequirement(key('shop_name'), () => true);
    sdk.registerDraftItem(rowsItem(itemId('test_item')));
    then(sdk);
};

describe('wizard runtime', () => {
    it('builds separate registries for each runtime, and installs no rule of its own', () => {
        const first = runtime();
        first.sdk.registerStep(stepNamed('a'));

        assert.equal(runtime().steps.has(stepNamed('a').id), false);
        assert.equal(first.requirements.isRequired(key('shop_name'), view), false);
    });

    it('logs a phrase the page configuration lacks and shows its key', () => {
        const logger = recordingLogger();

        assert.equal(runtime(logger).translator.t('no.such.phrase'), 'no.such.phrase');
        assert.deepEqual(logger.errors.map((entry) => entry.message), ['Missing phrase: no.such.phrase']);
    });

    it('starts from the session the page was printed with', () => {
        assert.equal(runtime().session.current(), config.session);
        assert.equal(runtime().session.revision(), 0);
    });
});

describe('applying a plug-in', () => {
    it('adds its steps, rules and draft items, and hands it its data and the wording', () => {
        const target = runtime();
        target.sdk.registerStep(stepNamed('basics'));
        let data: unknown;
        let phrase = '';
        applyPlugin(target, plugin((sdk) => {
            data = sdk.extensionData('sample');
            phrase = sdk.translator.t('frame.leave.confirm');
        }));

        assert.deepEqual(target.steps.ordered().placed.map((step) => step.id), ['basics', 'sample', 'review']);
        assert.equal(target.requirements.isRequired(key('shop_name'), view), true);
        assert.deepEqual(target.items.list().map((item) => item.id), ['test_item']);
        assert.deepEqual(data, { limit: 3 });
        assert.equal(phrase, 'frame.leave.confirm');
    });

    it('adds nothing when its register() throws half-way, and the next plug-in still registers', () => {
        const target = runtime();

        assert.throws(() => applyPlugin(target, plugin(() => {
            throw new Error('plug-in bug');
        })), /plug-in bug/);
        assertNothingFrom(target);

        applyPlugin(target, plugin());
        assert.deepEqual(target.items.list().map((item) => item.id), ['test_item']);
    });

    it('adds nothing when one of its steps takes an id already registered', () => {
        const target = runtime();
        target.sdk.registerStep(stepNamed('basics'));

        const taking = plugin((sdk) => sdk.registerStep(stepNamed('basics')));

        assert.throws(() => applyPlugin(target, taking), errorNamed('StepTakenError'));
        assertNothingFrom(target);
    });

    it('adds nothing when it registers one step id twice, or takes a closing step\'s id', () => {
        const twice = runtime();
        const repeating = plugin((sdk) => sdk.registerStep(stepNamed('sample')));
        assert.throws(() => applyPlugin(twice, repeating), errorNamed('StepTakenError'));
        assertNothingFrom(twice);

        const closing = runtime();
        const reviewing = plugin((sdk) => sdk.registerStep(stepNamed('review')));
        assert.throws(() => applyPlugin(closing, reviewing), errorNamed('StepTakenError'));
        assertNothingFrom(closing);
    });

    it('adds nothing when one of its draft items takes an id registered before, by another plug-in or itself', () => {
        const target = runtime();
        applyPlugin(target, (sdk) => sdk.registerDraftItem(rowsItem(itemId('test_item'))));

        assert.throws(() => applyPlugin(target, (sdk) => {
            sdk.registerStep(stepNamed('sample'));
            sdk.registerDraftItem(rowsItem(itemId('test_item')));
        }), errorNamed('DraftItemTakenError'));
        assert.equal(target.steps.has(stepNamed('sample').id), false);

        const twice = runtime();
        assert.throws(
            () => applyPlugin(twice, plugin((sdk) => sdk.registerDraftItem(rowsItem(itemId('test_item'))))),
            errorNamed('DraftItemTakenError'),
        );
        assertNothingFrom(twice);
    });

    it('adds nothing when it registers an item the server sent no state for', () => {
        const target = runtime();

        assert.throws(
            () => applyPlugin(target, plugin((sdk) => sdk.registerDraftItem(rowsItem(itemId('absent_item'))))),
            (error: unknown) => errorNamed('MissingItemSliceError')(error) && error instanceof Error
                && error.message.includes('absent_item'),
        );
        assertNothingFrom(target);
    });

    it('adds nothing when one of its items cannot read its state, naming the path', () => {
        const broken = parsePageConfig(pageConfigOf({ ...multiScopeState, items: { test_item: { rows: 'none' } } }));
        const target = createWizardRuntime(broken, {
            fetch: () => Promise.reject(new Error('no network in tests')),
            baseUrl: 'https://admin.test/',
            navigator: recordingNavigator(),
            logger: recordingLogger(),
        });

        assert.throws(
            () => applyPlugin(target, plugin()),
            (error: unknown) => errorNamed('ContractError')(error) && error instanceof Error
                && error.message.startsWith('$.state.items["test_item"].rows'),
        );
        assertNothingFrom(target);
    });
});

describe('closing steps', () => {
    it('come last in the order given, whatever the plug-ins anchor', () => {
        const target = runtime(recordingLogger(), [review, stepNamed('done')]);
        target.sdk.registerStep(stepNamed('basics'));
        applyPlugin(target, (sdk) => {
            sdk.registerStep(stepNamed('extra', 'basics'));
            sdk.registerStep(stepNamed('late', 'review'));
            sdk.registerStep(stepNamed('later', 'late'));
        });
        const { placed, unplaced } = target.steps.ordered();

        assert.deepEqual(placed.map((step) => step.id), ['basics', 'extra', 'review', 'done']);
        assert.deepEqual(unplaced.map((step) => step.id), ['late', 'later'], 'nothing may follow a closing step');
        assert.equal(target.steps.isClosing(review.id), true);
        assert.equal(target.steps.isClosing(stepNamed('basics').id), false);
    });

    it('cannot share an id', () => {
        assert.throws(() => runtime(recordingLogger(), [review, review]), errorNamed('StepTakenError'));
    });
});

describe('the runtime of the shared fixture', () => {
    it('registers both of its draft items', () => {
        const target = createWizardRuntime(parsePageConfig(multiScopePageConfig), {
            fetch: () => Promise.reject(new Error('no network in tests')),
            baseUrl: 'https://admin.test/',
            navigator: recordingNavigator(),
            logger: recordingLogger(),
        });
        applyPlugin(target, (sdk) => {
            sdk.registerDraftItem(rowsItem(itemId('test_item')));
            sdk.registerDraftItem(rowsItem(itemId('other_item')));
        });

        assert.deepEqual(target.items.list().map((item) => item.id), ['test_item', 'other_item']);
    });
});

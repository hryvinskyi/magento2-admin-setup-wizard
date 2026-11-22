/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The places of the frame's own parts a plug-in fills, as registration sees them: what one plug-in asks for is applied
 * with the rest of its registration or not at all, a place that holds one answer for the wizard refuses a second,
 * and the review's sections are placed in registration order or after the section they name.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parsePageConfig } from '../adapters/page-config.ts';
import { rowsItem } from '../test/fake-items.ts';
import { recordingLogger, recordingNavigator } from '../test/fakes.ts';
import { itemId, key } from '../test/fixtures/ids.ts';
import { multiScopePageConfig } from '../test/fixtures/page-config.ts';
import { stepNamed } from '../test/wizard-harness.tsx';
import { applyPlugin, createWizardRuntime, type PluginRegister, type WizardRuntime } from './runtime.ts';
import { createSlotRegistry, NO_SLOT_CONTRIBUTIONS, SlotTakenError, type ReviewSection } from './slots.ts';

const Empty = (): null => null;
const section = (id: string, after?: string): ReviewSection =>
    ({ id, component: Empty, ...(after === undefined ? {} : { after }) });

function runtime(): WizardRuntime {
    return createWizardRuntime(parsePageConfig(multiScopePageConfig), {
        fetch: () => Promise.reject(new Error('no network in tests')),
        baseUrl: 'https://admin.test/',
        navigator: recordingNavigator(),
        logger: recordingLogger(),
    });
}

const takenSlot = (slot: string) => (error: unknown): boolean =>
    error instanceof Error && error.name === 'SlotTakenError' && Reflect.get(error, 'slot') === slot;

/** A plug-in registering a step, a rule and an item, then `then`. */
const plugin = (then: PluginRegister): PluginRegister => (sdk) => {
    sdk.registerStep(stepNamed('sample'));
    sdk.registerRequirement(key('shop_name'), () => true);
    sdk.registerDraftItem(rowsItem(itemId('test_item')));
    then(sdk);
};

function assertNothingFrom(target: WizardRuntime): void {
    assert.equal(target.steps.has(stepNamed('sample').id), false, 'no step');
    assert.deepEqual(target.items.list(), [], 'no item');
}

describe('the slots a plug-in fills', () => {
    it('applies every slot a plug-in asks for together with its steps and items', () => {
        const target = runtime();
        const label = (): string => 'Save and go live';
        const badge = { badge: () => null };
        const panel = { title: () => 'Done' };
        applyPlugin(target, plugin((sdk) => {
            sdk.registerReviewSection(section('live'));
            sdk.registerSaveLabel(label);
            sdk.registerHeaderBadge(badge);
            sdk.registerSavedPanel(panel);
        }));

        assert.equal(target.steps.has(stepNamed('sample').id), true);
        assert.deepEqual(target.slots.sections().placed.map((placed) => placed.id), ['live']);
        assert.equal(target.slots.saveLabel(), label);
        assert.deepEqual(target.slots.headerBadges(), [badge]);
        assert.deepEqual(target.slots.savedPanels(), [panel]);
    });

    it('fails a second label whole: the plug-in that asked for it contributes nothing', () => {
        const target = runtime();
        const first = (): string => 'first';
        applyPlugin(target, (sdk) => sdk.registerSaveLabel(first));

        assert.throws(() => applyPlugin(target, plugin((sdk) => {
            sdk.registerHeaderBadge({ badge: () => null });
            sdk.registerSaveLabel(() => 'second');
        })), takenSlot('primary button label'));
        assertNothingFrom(target);
        assert.deepEqual(target.slots.headerBadges(), [], 'not even its other slots');
        assert.equal(target.slots.saveLabel(), first);
    });

    it('fails a plug-in that asks for the label twice itself', () => {
        const target = runtime();
        assert.throws(() => applyPlugin(target, plugin((sdk) => {
            sdk.registerSaveLabel(() => 'one');
            sdk.registerSaveLabel(() => 'two');
        })), SlotTakenError);
        assertNothingFrom(target);
        assert.equal(target.slots.saveLabel(), null);
    });

    it('refuses a second title for the saved panel, and a second line, but gathers every plug-in\'s facts', () => {
        const target = runtime();
        applyPlugin(target, (sdk) => sdk.registerSavedPanel({ title: () => 'One', facts: () => [] }));
        applyPlugin(target, (sdk) => sdk.registerSavedPanel({ text: () => 'Line', facts: () => [] }));
        applyPlugin(target, (sdk) => sdk.registerSavedPanel({ facts: () => [], links: () => null }));

        assert.throws(() => applyPlugin(target, plugin((sdk) => sdk.registerSavedPanel({ title: () => 'Two' }))),
            takenSlot('saved panel title'));
        assert.throws(() => applyPlugin(target, plugin((sdk) => sdk.registerSavedPanel({ text: () => 'Again' }))),
            takenSlot('saved panel text'));
        assertNothingFrom(target);
        assert.equal(target.slots.savedPanels().length, 3);
    });

    it('refuses a section id already taken, and fails that plug-in whole', () => {
        const target = runtime();
        applyPlugin(target, (sdk) => sdk.registerReviewSection(section('live')));

        assert.throws(() => applyPlugin(target, plugin((sdk) => sdk.registerReviewSection(section('live')))),
            takenSlot('review section live'));
        assertNothingFrom(target);
    });

    it('registers straight into the runtime one call at a time, refusing a taken slot', () => {
        const target = runtime();
        target.sdk.registerSaveLabel(() => 'first');

        assert.throws(() => target.sdk.registerSaveLabel(() => 'second'), SlotTakenError);
        target.sdk.registerReviewSection(section('one'));
        target.sdk.registerHeaderBadge({ badge: () => null });
        target.sdk.registerSavedPanel({ facts: () => [] });
        assert.equal(target.slots.sections().placed.length, 1);
        assert.equal(target.slots.headerBadges().length, 1);
        assert.equal(target.slots.savedPanels().length, 1);
    });
});

describe('the review\'s sections', () => {
    it('come in registration order, a section that names another right after it', () => {
        const slots = createSlotRegistry();
        slots.add({ ...NO_SLOT_CONTRIBUTIONS, sections: [section('first'), section('second')] });
        slots.add({ ...NO_SLOT_CONTRIBUTIONS, sections: [section('after_first', 'first'), section('orphan', 'gone')] });

        const order = slots.sections();
        assert.deepEqual(order.placed.map((placed) => placed.id), ['first', 'after_first', 'second']);
        assert.deepEqual(order.unplaced.map((unplaced) => unplaced.id), ['orphan']);
    });

    it('checks without adding', () => {
        const slots = createSlotRegistry();
        slots.check({ ...NO_SLOT_CONTRIBUTIONS, sections: [section('first')] });

        assert.deepEqual(slots.sections().placed, []);
    });
});

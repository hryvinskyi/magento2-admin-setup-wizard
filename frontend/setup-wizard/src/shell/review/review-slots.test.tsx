/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The frame's own parts as the plug-ins fill them, inside the real shell: a draft item's row at its scope, the
 * sections of the closing step, the primary button's label, the saved panel, the header's badges, and an item saved
 * last — held while something before it is not stored. Whatever a plug-in's part throws, the frame draws its own part
 * without it, logs it once, and saving keeps working.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/preact';
import type { JSX } from 'preact';
import {
    itemEdit,
    RequestError,
    requireStepId,
    useDraftItem,
    useStepNavigation,
    useWizard,
    type BadgeVariant,
    type HeaderBadge,
    type PluginRegister,
    type RegisteredDraftItem,
    type SaveRequest,
    type SaveResponse,
    type StepContribution,
    type WizardAction,
} from '@hryvinskyi/admin-setup-wizard';
import { rowsItem, rowsServer, serveRows, type RowsItemOptions, type RowsState, type RowSwitch } from '../../test/fake-items.ts';
import {
    deferred,
    recordingLogger,
    recordingSettings,
    recordingTransports,
    settle,
    type RecordingLogger,
    type RecordingSettings,
    type RecordingTransports,
} from '../../test/fakes.ts';
import { itemId, key, scope, snapshotOf } from '../../test/fixtures/ids.ts';
import { multiScopePageConfig } from '../../test/fixtures/page-config.ts';
import { multiScopeState, withChanges } from '../../test/fixtures/wire-state.ts';
import { renderShell, type RenderedShell } from '../../test/render-shell.tsx';
import { stepNamed } from '../../test/wizard-harness.tsx';

afterEach(cleanup);

type RowsItem = RegisteredDraftItem<RowsState, RowSwitch>;

const set = (at: string, setting: string, value: string | boolean): WizardAction =>
    ({ type: 'set', scope: scope(at), key: key(setting), value });
const switchRow = (item: RowsItem, code: string, enabled: boolean): WizardAction =>
    ({ type: 'editItem', edit: itemEdit(item, { code, enabled }) });

/** A step whose buttons make the named lists of edits, as a person makes them on other steps. */
function probeStep(lists: Readonly<Record<string, readonly WizardAction[]>>): StepContribution {
    function ProbeStep(): JSX.Element {
        const { dispatch } = useWizard();
        return (
            <div>
                {Object.entries(lists).map(([name, actions]) => (
                    <button key={name} type="button" onClick={() => actions.forEach(dispatch)}>{name}</button>
                ))}
            </div>
        );
    }
    return { ...stepNamed('sample'), component: ProbeStep };
}

/** The answer of a store that saves every change it is sent. */
function storeEverything(request: SaveRequest): Promise<SaveResponse> {
    return Promise.resolve({
        results: request.changes.map((change) => ({ scope: scope(change.scope), key: key(change.key), status: 'saved' })),
        snapshot: snapshotOf(withChanges(multiScopeState, request.changes)),
    });
}

/** Item endpoints that store what they are sent. */
function storingTransports(): RecordingTransports {
    const servers = new Map([
        ['test_item', rowsServer(multiScopeState.items['test_item'] ?? {})],
        ['other_item', rowsServer(multiScopeState.items['other_item'] ?? {})],
    ]);
    return recordingTransports((call) => {
        const server = servers.get(call.item);
        return server === undefined ? Promise.reject(new RequestError('server')) : Promise.resolve(serveRows(server, call.body));
    });
}

interface Setup {
    readonly lists?: Readonly<Record<string, readonly WizardAction[]>>;
    /** The lists clicked before moving on to the review; by default all of them. */
    readonly now?: readonly string[];
    readonly plugins?: readonly PluginRegister[];
    readonly settings?: RecordingSettings;
    readonly transports?: RecordingTransports;
    readonly logger?: RecordingLogger;
}

/** Opens the wizard on the probe step, makes the named edits and goes on to the review. */
function review(setup: Setup = {}): RenderedShell {
    const lists = setup.lists ?? {};
    const shell = renderShell(multiScopePageConfig, {
        steps: [stepNamed('basics'), probeStep(lists)],
        plugins: setup.plugins ?? [],
        step: requireStepId('sample'),
        settings: setup.settings ?? recordingSettings(storeEverything),
        itemTransports: (setup.transports ?? storingTransports()).transports,
        ...(setup.logger === undefined ? {} : { logger: setup.logger }),
    });
    (setup.now ?? Object.keys(lists)).forEach((name) => fireEvent.click(screen.getByRole('button', { name })));
    fireEvent.click(screen.getByRole('button', { name: 'frame.action.continue' }));
    assert.equal(screen.getByRole('heading', { level: 2 }).textContent, 'frame.step.review.title');
    return shell;
}

/** Registers the draft items. */
const itemsPlugin = (...items: readonly RowsItem[]): PluginRegister => (sdk) => {
    items.forEach((item) => sdk.registerDraftItem(item));
};

const table = (): HTMLElement => screen.getByRole('table', { name: 'frame.review.changes' });
const changeRows = (): HTMLElement[] =>
    within(table()).getAllByRole('row').filter((row) => within(row).queryAllByRole('cell').length > 0);
const scopeCell = (row: HTMLElement): string =>
    row.querySelector('.admin-setup-wizard-review__scope .hui-badge')?.textContent ?? '';
const primary = (): HTMLElement | null => document.querySelector('.admin-setup-wizard-footer .hui-button--primary');
const panel = (): HTMLElement => {
    const found = document.querySelector('.admin-setup-wizard-success');
    assert.ok(found instanceof HTMLElement, 'the saved panel is shown');
    return found;
};
const facts = (): [string, string][] => [...panel().querySelectorAll('.hui-facts__item')]
    .map((fact) => [fact.querySelector('dt')?.textContent ?? '', fact.querySelector('dd')?.textContent ?? '']);
const messages = (logger: RecordingLogger): string[] => logger.errors.map((error) => error.message);

async function saveEverything(): Promise<void> {
    const button = primary();
    assert.ok(button instanceof HTMLElement);
    fireEvent.click(button);
    await act(settle);
}

describe('a draft item row at a scope', () => {
    const scoped = (id: string, options: RowsItemOptions): RowsItem => rowsItem(itemId(id), undefined, options);

    it('shows its scope in the review and among the scopes the save changed', async () => {
        const item = scoped('test_item', { scopeOf: () => scope('website:2') });
        review({ plugins: [itemsPlugin(item)], lists: { edit: [switchRow(item, 'beta', true)] } });

        const [row] = changeRows();
        assert.ok(row);
        assert.equal(scopeCell(row), 'scope.second');
        assert.ok(within(row).getByRole('button', { name: 'frame.review.discard_row' }), 'discarded as a scoped change');
        assert.ok(screen.getByText('frame.review.count'), 'the count names the scope');

        await saveEverything();
        assert.deepEqual(facts(), [
            ['frame.success.fact.changes', '1'],
            ['frame.success.fact.scopes', 'scope.second'],
        ]);
    });

    it('shows no scope for a scope the wizard does not hold, and reports the item and row once', async () => {
        const logger = recordingLogger();
        const item = scoped('test_item', { scopeOf: () => scope('store:99') });
        review({
            plugins: [itemsPlugin(item)],
            lists: { edit: [switchRow(item, 'beta', true)], more: [set('default', 'notify_admin', false)] },
            now: ['edit'],
            logger,
        });

        const [row] = changeRows();
        assert.ok(row);
        assert.equal(scopeCell(row), '', 'no scope');
        const stepper = screen.getByRole('navigation', { name: 'frame.stepper.label' });
        fireEvent.click(within(stepper).getByRole('button', { name: /^step\.sample\.title/ }));
        fireEvent.click(screen.getByRole('button', { name: 'more' }));
        fireEvent.click(within(stepper).getByRole('button', { name: /^frame\.step\.review\.title/ }));
        assert.equal(changeRows().length, 2, 'the review is shown again, every row in it');

        const reported = messages(logger).filter((message) => message.includes('store:99'));
        assert.equal(reported.length, 1);
        assert.match(reported[0] ?? '', /test_item.*beta|beta.*test_item/);

        await saveEverything();
        assert.deepEqual(facts().map(([label]) => label), ['frame.success.fact.changes', 'frame.success.fact.scopes']);
        assert.equal(facts()[1]?.[1], 'frame.field.reach.default', 'a scope the wizard does not hold is not named');
    });

    it('says when the saved changes named no scope', async () => {
        const item = rowsItem(itemId('test_item'));
        review({ plugins: [itemsPlugin(item)], lists: { edit: [switchRow(item, 'beta', true)] } });

        await saveEverything();
        assert.deepEqual(facts()[1], ['frame.success.fact.scopes', 'frame.success.scopes.none']);
    });
});

describe('the sections of the closing step', () => {
    const textSection = (id: string, after?: string) => ({
        id,
        ...(after === undefined ? {} : { after }),
        component: (): JSX.Element => <p data-section={id}>{`section ${id}`}</p>,
    });
    const sectionIds = (): (string | undefined)[] =>
        [...document.querySelectorAll<HTMLElement>('[data-section]')].map((element) => element.dataset['section']);

    it('come under "Nothing to save" in their order, a section that names another right after it', () => {
        review({
            plugins: [
                (sdk) => sdk.registerReviewSection(textSection('first')),
                (sdk) => {
                    sdk.registerReviewSection(textSection('second'));
                    sdk.registerReviewSection(textSection('between', 'first'));
                },
            ],
        });

        assert.ok(screen.getByText('frame.review.nothing.title'));
        assert.deepEqual(sectionIds(), ['first', 'between', 'second']);
    });

    it('come under the table of changes', () => {
        review({
            plugins: [(sdk) => sdk.registerReviewSection(textSection('only'))],
            lists: { edit: [set('default', 'notify_admin', false)] },
        });

        const section = document.querySelector('[data-section="only"]');
        assert.ok(section);
        assert.ok(table().compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING, 'after the table');
    });

    it('read the draft item and the steps through the SDK\'s hooks', () => {
        const item = rowsItem(itemId('test_item'));
        function ItemSection(): JSX.Element {
            const rows = useDraftItem(item);
            const navigation = useStepNavigation();
            return (
                <div>
                    <p data-section="item">{`edits ${rows.state.edits.size}`}</p>
                    <button type="button" onClick={() => navigation.visit(requireStepId('basics'))}>go basics</button>
                </div>
            );
        }
        review({
            plugins: [itemsPlugin(item), (sdk) => sdk.registerReviewSection({ id: 'item', component: ItemSection })],
            lists: { edit: [switchRow(item, 'beta', true)] },
        });

        assert.equal(document.querySelector('[data-section="item"]')?.textContent, 'edits 1');
        fireEvent.click(screen.getByRole('button', { name: 'go basics' }));
        assert.equal(screen.getByRole('heading', { level: 2 }).textContent, 'step.basics.title');
    });

    it('keep working around one that throws, and the save works; none is shown once everything is saved', async () => {
        const logger = recordingLogger();
        const Broken = (): JSX.Element => {
            throw new Error('a bug in the section');
        };
        const settings = recordingSettings(storeEverything);
        review({
            plugins: [(sdk) => {
                sdk.registerReviewSection(textSection('before'));
                sdk.registerReviewSection({ id: 'broken', component: Broken });
                sdk.registerReviewSection(textSection('after'));
            }],
            lists: { edit: [set('default', 'notify_admin', false)] },
            settings,
            logger,
        });

        assert.deepEqual(sectionIds(), ['before', 'after']);
        assert.ok(screen.getByText('frame.step.failed'), 'the broken one says so in its place');
        assert.deepEqual(messages(logger), ['The wizard review section broken failed to render']);

        await saveEverything();
        assert.equal(settings.calls.length, 1);
        assert.ok(panel());
        assert.deepEqual(sectionIds(), [], 'no section on the saved panel');
        assert.equal(screen.queryByText('frame.step.failed'), null);
    });

    it('logs a section whose anchor never appeared once, and leaves it out', () => {
        const logger = recordingLogger();
        review({
            plugins: [(sdk) => {
                sdk.registerReviewSection(textSection('kept'));
                sdk.registerReviewSection(textSection('orphan', 'missing'));
            }],
            logger,
        });

        assert.deepEqual(sectionIds(), ['kept']);
        assert.deepEqual(messages(logger), ['The wizard review section orphan follows missing, which is not there']);
    });
});

describe('the primary button\'s label', () => {
    it('follows the draft: the plug-in\'s label while its item is pending, the frame\'s again once it is not', () => {
        const item = rowsItem(itemId('test_item'));
        review({
            plugins: [itemsPlugin(item), (sdk) => sdk.registerSaveLabel((context) =>
                (context.itemState(item).edits.size > 0 ? 'Save and switch on' : null))],
            lists: { on: [switchRow(item, 'beta', true)], off: [switchRow(item, 'beta', false)] },
            now: ['on'],
        });

        assert.equal(primary()?.textContent, 'Save and switch on');
        const stepper = screen.getByRole('navigation', { name: 'frame.stepper.label' });
        fireEvent.click(within(stepper).getByRole('button', { name: /^step\.sample\.title/ }));
        fireEvent.click(screen.getByRole('button', { name: 'off' }));
        fireEvent.click(within(stepper).getByRole('button', { name: /^frame\.step\.review\.title/ }));
        assert.equal(primary()?.textContent, 'frame.action.save_all');
    });

    it('says the frame\'s "Saving…" while the save is in flight', () => {
        const answer = deferred<SaveResponse>();
        review({
            plugins: [(sdk) => sdk.registerSaveLabel(() => 'Save and switch on')],
            lists: { edit: [set('default', 'notify_admin', false)] },
            settings: recordingSettings(() => answer.promise),
        });

        fireEvent.click(screen.getByRole('button', { name: 'Save and switch on' }));
        assert.equal(primary()?.textContent, 'frame.action.saving');
    });

    it('falls back to the frame\'s label when the plug-in\'s throws, and logs it once', () => {
        const logger = recordingLogger();
        review({
            plugins: [(sdk) => sdk.registerSaveLabel(() => {
                throw new Error('a bug in the label');
            })],
            lists: { one: [set('default', 'notify_admin', false)], two: [set('default', 'shop_name', 'Renamed')] },
            logger,
        });

        assert.equal(primary()?.textContent, 'frame.action.save_all');
        assert.deepEqual(messages(logger), ['The wizard primary button label failed']);
    });
});

describe('the saved panel', () => {
    const edits = { edit: [set('default', 'notify_admin', false), set('website:1', 'shop_name', 'Renamed')] };

    it('shows the frame\'s title, line and two facts, and no way out of its own', async () => {
        review({ lists: edits });
        await saveEverything();

        const shown = panel();
        assert.equal(shown.getAttribute('role'), 'status');
        assert.ok(within(shown).getByRole('heading', { level: 3, name: 'frame.success.count.other' }));
        assert.ok(within(shown).getByText('frame.success.text'));
        assert.deepEqual(facts(), [
            ['frame.success.fact.changes', '2'],
            ['frame.success.fact.scopes', 'frame.field.reach.default and scope.main'],
        ]);
        assert.deepEqual(within(shown).queryAllByRole('link'), [], 'the header carries the ways out');
        assert.equal(within(shown).queryAllByRole('listitem').length, 0, 'no list of the saved changes');
    });

    it('shows a plug-in\'s title, line, facts after the frame\'s, and its ways on with and without a heading', async () => {
        const item = rowsItem(itemId('test_item'));
        review({
            plugins: [
                itemsPlugin(item),
                (sdk) => sdk.registerSavedPanel({
                    title: (context) => `Saved ${context.report.rows.size}. It is live.`,
                    text: () => 'From the next page view every visitor is asked.',
                    facts: (context) => [{ label: 'Rows on', value: String(context.itemState(item).stored.get('beta')) }],
                    links: () => ({
                        items: [{ title: 'Try it', meta: 'Open a page.', href: 'https://admin.test/try', action: 'Open it' }],
                    }),
                }),
                (sdk) => sdk.registerSavedPanel({
                    facts: () => [{ label: 'Revision', value: '4' }],
                    links: () => ({
                        heading: 'Next',
                        subtitle: 'Places to look.',
                        items: [{ title: 'Read the log', href: 'https://admin.test/log', action: 'Open the log' }],
                    }),
                }),
            ],
            lists: { ...edits, item: [switchRow(item, 'beta', true)] },
        });
        await saveEverything();

        const shown = panel();
        assert.ok(within(shown).getByRole('heading', { level: 3, name: 'Saved 3. It is live.' }));
        assert.ok(within(shown).getByText('From the next page view every visitor is asked.'));
        assert.equal(within(shown).queryByText('frame.success.text'), null);
        assert.deepEqual(facts(), [
            ['frame.success.fact.changes', '3'],
            ['frame.success.fact.scopes', 'frame.field.reach.default and scope.main'],
            ['Rows on', 'true'],
            ['Revision', '4'],
        ]);
        const inside = within(shown).getByRole('link', { name: 'Open it' });
        assert.equal(inside.getAttribute('href'), 'https://admin.test/try');
        assert.ok(within(shown).getByText('Open a page.'));

        const card = screen.getByRole('heading', { level: 3, name: 'Next' }).closest('.hui-card');
        assert.ok(card instanceof HTMLElement, 'a list with a heading is a card of its own');
        assert.equal(shown.contains(card), false);
        assert.ok(within(card).getByText('Places to look.'));
        assert.equal(within(card).getByRole('link', { name: 'Open the log' }).getAttribute('href'), 'https://admin.test/log');
    });

    it('leaves out a part that throws, keeps the frame\'s own, and logs each once', async () => {
        const logger = recordingLogger();
        const fail = (): never => {
            throw new Error('a bug in the panel');
        };
        review({
            plugins: [
                (sdk) => sdk.registerSavedPanel({ title: fail, facts: fail, links: fail }),
                (sdk) => sdk.registerSavedPanel({ facts: () => [{ label: 'Kept', value: 'yes' }] }),
            ],
            lists: edits,
            logger,
        });
        await saveEverything();

        assert.ok(within(panel()).getByRole('heading', { level: 3, name: 'frame.success.count.other' }));
        assert.deepEqual(facts().map(([label]) => label), [
            'frame.success.fact.changes',
            'frame.success.fact.scopes',
            'Kept',
        ]);
        assert.deepEqual(within(panel()).queryAllByRole('link'), []);
        assert.deepEqual(messages(logger), [
            'The wizard saved panel 1 title failed',
            'The wizard saved panel 1 facts failed',
            'The wizard saved panel 1 links failed',
        ]);
    });
});

describe('the header\'s badges', () => {
    const headerBadges = (): string[] => [...document.querySelectorAll('.admin-setup-wizard-header__actions .hui-badge')]
        .map((badge) => `${badge.className} ${badge.textContent ?? ''}`);

    it('shows each badge before the ways out, following the draft', () => {
        const item = rowsItem(itemId('test_item'));
        review({
            plugins: [itemsPlugin(item), (sdk) => sdk.registerHeaderBadge({
                badge: (context) => (context.itemState(item).edits.size > 0
                    ? { variant: 'on', text: 'Banner on' }
                    : { variant: 'off', text: 'Banner off' }),
            })],
            lists: { on: [switchRow(item, 'beta', true)] },
            now: [],
        });

        assert.deepEqual(headerBadges(), ['hui-badge hui-badge--off Banner off']);
        const actions = document.querySelector('.admin-setup-wizard-header__actions');
        assert.ok(actions?.firstElementChild?.classList.contains('hui-badge'), 'before the ways out');

        const stepper = screen.getByRole('navigation', { name: 'frame.stepper.label' });
        fireEvent.click(within(stepper).getByRole('button', { name: /^step\.sample\.title/ }));
        fireEvent.click(screen.getByRole('button', { name: 'on' }));
        assert.deepEqual(headerBadges(), ['hui-badge hui-badge--on Banner on']);
    });

    it('reads a badge again when its own state announces a change', () => {
        let live = false;
        const listeners = new Set<() => void>();
        const badge: HeaderBadge = {
            badge: () => ({ variant: live ? 'on' : 'off', text: live ? 'Live' : 'Off' }),
            subscribe: (listener) => {
                listeners.add(listener);
                return () => listeners.delete(listener);
            },
        };
        review({ plugins: [(sdk) => sdk.registerHeaderBadge(badge)] });
        assert.deepEqual(headerBadges(), ['hui-badge hui-badge--off Off']);

        act(() => {
            live = true;
            listeners.forEach((listener) => listener());
        });
        assert.deepEqual(headerBadges(), ['hui-badge hui-badge--on Live']);
        cleanup();
        assert.equal(listeners.size, 0, 'unsubscribed when the header goes');
    });

    it('leaves out a badge that throws or names a variant the kit does not have, and logs each once', () => {
        const logger = recordingLogger();
        review({
            plugins: [(sdk) => {
                sdk.registerHeaderBadge({
                    badge: () => {
                        throw new Error('a bug in the badge');
                    },
                });
                sdk.registerHeaderBadge({ badge: () => ({ variant: 'neutral', text: 'Kept' }) });
                // What a plug-in written without the declarations could answer.
                sdk.registerHeaderBadge({ badge: () => ({ variant: String('sparkly') as BadgeVariant, text: 'Odd' }) });
            }],
            lists: { edit: [set('default', 'notify_admin', false)] },
            logger,
        });
        fireEvent.click(screen.getByRole('button', { name: 'frame.review.discard_all' }));

        assert.deepEqual(headerBadges(), ['hui-badge hui-badge--neutral Kept']);
        assert.deepEqual(messages(logger), ['The wizard header badge 1 failed', 'The wizard header badge 3 failed']);
    });
});

describe('an item saved last, in the review', () => {
    it('is held with its change pending while the settings are not stored, and sent by the next Save all', async () => {
        let failing = true;
        const settings = recordingSettings((request) =>
            (failing ? Promise.reject(new RequestError('network')) : storeEverything(request)));
        const transports = storingTransports();
        const live = rowsItem(itemId('other_item'), undefined, { saveOrder: 'last' });
        review({
            plugins: [itemsPlugin(live)],
            lists: { edit: [set('default', 'notify_admin', false), switchRow(live, 'gamma', true)] },
            settings,
            transports,
        });

        await saveEverything();
        assert.equal(transports.calls.length, 0, 'the item saved last is not sent');
        const outcomes = changeRows().map((row) => row.querySelector('.admin-setup-wizard-review__outcome')?.textContent);
        assert.deepEqual(outcomes, ['frame.review.outcome.network', 'frame.review.outcome.held']);

        failing = false;
        await saveEverything();
        assert.deepEqual(transports.calls.map((call) => call.item), ['other_item']);
        assert.ok(panel());
    });

    it('never leaves the save unsettled when the item saved last throws as it is sent', async () => {
        const own = rowsItem(itemId('other_item'), undefined, { saveOrder: 'last' });
        const broken: RowsItem = {
            ...own,
            send: () => {
                throw new Error('a bug in the item');
            },
        };
        const logger = recordingLogger();
        review({ plugins: [itemsPlugin(broken)], lists: { edit: [switchRow(broken, 'gamma', true)] }, logger });

        await saveEverything();
        assert.equal(primary()?.textContent, 'frame.action.save_all', 'the save ended');
        assert.equal(primary()?.hasAttribute('disabled'), false, 'and can be sent again');
        const [row] = changeRows();
        assert.equal(row?.querySelector('.admin-setup-wizard-review__outcome')?.textContent, 'frame.review.outcome.server');
        assert.deepEqual(messages(logger), ['Saving the wizard failed']);
    });
});

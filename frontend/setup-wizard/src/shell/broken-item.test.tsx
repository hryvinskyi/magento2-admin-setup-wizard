/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * A plug-in's fault is never the page's: a draft item that throws costs its own rows and nothing else. The frame
 * mounts, the stepper and the footer work, the other changes are reviewed and saved, every save settles and can be
 * started again, and each failure is logged once.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/preact';
import type { JSX } from 'preact';
import {
    itemEdit,
    requireStepId,
    useWizard,
    type RegisteredDraftItem,
    type SaveRequest,
    type SaveResponse,
    type WizardAction,
} from '@hryvinskyi/admin-setup-wizard';
import { rowsItem, rowsServer, serveRows, type RowsState, type RowSwitch } from '../test/fake-items.ts';
import { recordingSettings, recordingTransports, settle, type CallRecord } from '../test/fakes.ts';
import { itemId, key, scope, snapshotOf } from '../test/fixtures/ids.ts';
import { multiScopePageConfig } from '../test/fixtures/page-config.ts';
import { multiScopeState, withChanges } from '../test/fixtures/wire-state.ts';
import { renderShell, type RenderedShell } from '../test/render-shell.tsx';
import { stepNamed } from '../test/wizard-harness.tsx';

afterEach(cleanup);

type RowsItem = RegisteredDraftItem<RowsState, RowSwitch>;

const boom = new Error('plug-in bug');
const fail = (): never => {
    throw boom;
};

const storeEverything = (request: SaveRequest): Promise<SaveResponse> => Promise.resolve({
    results: request.changes.map((change) => ({ scope: scope(change.scope), key: key(change.key), status: 'saved' })),
    snapshot: snapshotOf(withChanges(multiScopeState, request.changes)),
});

interface Page {
    readonly shell: RenderedShell;
    readonly log: CallRecord[];
}

/** The wizard with two items; a step whose button makes the given edits; opened on that step. */
function open(first: RowsItem, second: RowsItem, edits: readonly WizardAction[]): Page {
    const log: CallRecord[] = [];
    const servers = new Map([
        [first.id, rowsServer(multiScopeState.items['test_item'] ?? {})],
        [second.id, rowsServer(multiScopeState.items['other_item'] ?? {})],
    ]);
    const settings = recordingSettings(storeEverything, log);
    const transports = recordingTransports((call) => {
        const endpoint = servers.get(call.item);
        return endpoint === undefined ? Promise.reject(boom) : Promise.resolve(serveRows(endpoint, call.body));
    }, log);
    function EditStep(): JSX.Element {
        const { dispatch } = useWizard();
        return <button type="button" onClick={() => edits.forEach(dispatch)}>edit</button>;
    }
    const shell = renderShell(multiScopePageConfig, {
        steps: [stepNamed('basics'), { ...stepNamed('sample'), component: EditStep }],
        plugins: [(sdk) => {
            sdk.registerDraftItem(first);
            sdk.registerDraftItem(second);
        }],
        settings,
        itemTransports: transports.transports,
        step: requireStepId('sample'),
    });
    return { shell, log };
}

const button = (name: string): HTMLElement => screen.getByRole('button', { name });
const footer = (): string => document.querySelector('.admin-setup-wizard-footer [role="status"]')?.textContent ?? '';
const stepper = (): HTMLElement => screen.getByRole('navigation', { name: 'frame.stepper.label' });
const labels = (): string[] => within(screen.getByRole('table')).getAllByRole('row')
    .filter((row) => within(row).queryAllByRole('cell').length > 0)
    .map((row) => within(row).getByRole('rowheader').textContent ?? '');
const calls = (log: readonly CallRecord[]): string[] => log.map((call) => (call.to === 'item' ? call.item : call.to));
const messages = (page: Page): string[] => page.shell.logger.errors.map((error) => error.message);

const switchRow = (item: RowsItem, code: string): WizardAction =>
    ({ type: 'editItem', edit: itemEdit(item, { code, enabled: true }) });
const RENAME: WizardAction = { type: 'set', scope: scope('default'), key: key('shop_name'), value: 'Renamed' };

describe('a draft item whose every question throws', () => {
    it('costs its own rows only: the frame works, the healthy item is saved, each fault logged once', async () => {
        const healthy = rowsItem(itemId('test_item'));
        const broken: RowsItem = {
            ...rowsItem(itemId('other_item')),
            isPending: fail,
            reviewRows: fail,
            issues: fail,
            discard: fail,
            discardRow: fail,
            send: fail,
        };
        const page = open(healthy, broken, [switchRow(healthy, 'beta')]);
        assert.equal(screen.getByRole('heading', { level: 2 }).textContent, 'step.sample.title');

        fireEvent.click(button('edit'));
        assert.equal(footer(), 'frame.footer.unsaved.oneframe.footer.unsaved_note');
        fireEvent.click(button('frame.action.continue'));
        assert.deepEqual(labels(), ['beta']);

        fireEvent.click(button('frame.review.discard_all'));
        fireEvent.click(button('frame.review.discard_all.yes'));
        assert.equal(footer(), 'frame.footer.none', 'the healthy item is discarded; the broken one stays as it was');

        fireEvent.click(within(stepper()).getByRole('button', { name: /^step\.sample\.title/ }));
        fireEvent.click(button('edit'));
        fireEvent.click(within(stepper()).getByRole('button', { name: /^frame\.step\.review\.title/ }));
        fireEvent.click(button('frame.action.save_all'));
        await act(settle);

        assert.deepEqual(calls(page.log), ['test_item'], 'only the healthy item is sent');
        assert.ok(screen.getByText('frame.success.text'));
        assert.deepEqual([...messages(page)].sort(), [
            'The wizard draft item other_item discard failed',
            'The wizard draft item other_item issues failed',
            'The wizard draft item other_item pending check failed',
            'The wizard draft item other_item review rows failed',
        ], 'each fault is logged once');
    });
});

describe('a save with an item that breaks while it is saved', () => {
    /** The test item, first, with some of its functions replaced; the patch may call the item's own. */
    function brokenFirst(patch: (own: RowsItem) => Partial<RowsItem>): Page {
        const own = rowsItem(itemId('test_item'));
        const first: RowsItem = { ...own, ...patch(own) };
        const second = rowsItem(itemId('other_item'));
        const page = open(first, second, [RENAME, switchRow(first, 'beta'), switchRow(second, 'gamma')]);
        fireEvent.click(button('edit'));
        fireEvent.click(button('frame.action.continue'));
        fireEvent.click(button('frame.action.save_all'));
        return page;
    }

    it('skips an item whose rows cannot be read and saves the settings and the next item', async () => {
        const page = brokenFirst(() => ({ reviewRows: fail }));
        await act(settle);

        assert.deepEqual(calls(page.log), ['settings', 'other_item']);
        assert.ok(screen.getByText('frame.success.text'), 'everything the review showed was saved');
        assert.deepEqual(messages(page), ['The wizard draft item test_item review rows failed']);
    });

    for (const [name, patch, sent] of [
        ['whose save throws at once', () => ({ send: fail }), ['settings', 'other_item']],
        ['whose settlement throws', (own: RowsItem) => ({
            send: async (...args: Parameters<RowsItem['send']>) => {
                await own.send(...args);
                return fail;
            },
        }), ['settings', 'test_item', 'other_item']],
    ] as const) {
        it(`settles a save with an item ${name}: the rest is saved, its row failed, Save all works again`, async () => {
            const page = brokenFirst(patch);
            await act(settle);

            assert.deepEqual(calls(page.log), sent);
            assert.deepEqual(labels(), ['beta'], 'the settings and the other item were saved');
            const outcome = document.querySelector('.admin-setup-wizard-review__outcome')?.textContent;
            assert.equal(outcome, 'frame.review.outcome.server');
            assert.ok(screen.getByText('frame.save.partial'));
            assert.equal(footer(), 'frame.footer.unsaved.one', 'the store is settled, the edit kept');
            assert.deepEqual(messages(page), ['Saving the wizard failed']);

            page.log.length = 0;
            fireEvent.click(button('frame.action.save_all'));
            await act(settle);
            assert.deepEqual(calls(page.log), sent.filter((call) => call === 'test_item'), 'only the failed row');
            assert.equal(footer(), 'frame.footer.unsaved.one');
        });
    }
});

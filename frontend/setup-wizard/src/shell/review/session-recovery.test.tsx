/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The admin session ending in the middle of a save, through the shell, the real JSON client and gateways over a fake
 * network: the review says so with Retry, the page renews its session once, the calls still to come and the retry go
 * to the renewed addresses with the renewed form key, and no edit is lost on the way.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/preact';
import type { JSX } from 'preact';
import { itemEdit, requireStepId, useWizard, type WizardAction } from '@hryvinskyi/admin-setup-wizard';
import { rowsItem } from '../../test/fake-items.ts';
import { recordingFetch, settle, type FetchCall, type RecordingFetch } from '../../test/fakes.ts';
import { itemId, key, scope } from '../../test/fixtures/ids.ts';
import { address, FORM_KEY, multiScopePageConfig, sessionValues } from '../../test/fixtures/page-config.ts';
import { multiScopeState, withChanges } from '../../test/fixtures/wire-state.ts';
import { renderShell, type RenderedShell } from '../../test/render-shell.tsx';
import { stepNamed } from '../../test/wizard-harness.tsx';

afterEach(cleanup);

const TEST_ITEM = rowsItem(itemId('test_item'));
const EXPIRED = { ajaxExpired: 1, ajaxRedirect: 'https://admin.test/admin/' };
const SESSION = 'https://admin.test/admin/wizard/session/id/test_wizard/';
const RENAME = { scope: 'default', key: 'shop_name', op: 'set', value: 'Renamed' } as const;

/** Opens the review after renaming the shop and, when asked, switching a row of the test item. */
function reviewOver(network: RecordingFetch, withItem: boolean): RenderedShell {
    const edits: WizardAction[] = [{ type: 'set', scope: scope('default'), key: key('shop_name'), value: 'Renamed' }];
    if (withItem) {
        edits.push({ type: 'editItem', edit: itemEdit(TEST_ITEM, { code: 'beta', enabled: true }) });
    }
    function EditStep(): JSX.Element {
        const { dispatch } = useWizard();
        return <button type="button" onClick={() => edits.forEach(dispatch)}>edit</button>;
    }
    const shell = renderShell(multiScopePageConfig, {
        fetch: network.fetch,
        steps: [{ ...stepNamed('sample'), component: EditStep }],
        plugins: [(sdk) => sdk.registerDraftItem(TEST_ITEM)],
        step: requireStepId('sample'),
    });
    fireEvent.click(screen.getByRole('button', { name: 'edit' }));
    fireEvent.click(screen.getByRole('button', { name: 'frame.action.continue' }));
    return shell;
}

async function answer(call: FetchCall | undefined, status: number, body: unknown): Promise<void> {
    assert.ok(call !== undefined, 'a request is waiting for its answer');
    await act(async () => {
        call.answer(status, body);
        await settle();
        await settle();
    });
}

const target = (call: FetchCall | undefined): string =>
    (call === undefined ? '' : `${call.url.origin}${call.url.pathname}`);

const bodyOf = (call: FetchCall | undefined): unknown => JSON.parse(String(call?.init.body));

const footer = (): string => document.querySelector('.admin-setup-wizard-footer [role="status"]')?.textContent ?? '';

const expiredStrip = (): HTMLElement => {
    const strip = screen.getAllByRole('alert').find((alert) => alert.textContent?.startsWith('frame.request.expired'));
    assert.ok(strip !== undefined, 'the review says the session ended');
    return strip;
};

const stored = {
    results: [{ scope: 'default', key: 'shop_name', status: 'saved' }],
    state: withChanges(multiScopeState, [RENAME]),
};

describe('an admin session that ends in the middle of a save', () => {
    it('is renewed once; the calls still to come and the retry go to the renewed addresses', async () => {
        const network = recordingFetch();
        const shell = reviewOver(network, true);
        fireEvent.click(screen.getByRole('button', { name: 'frame.action.save_all' }));
        await act(settle);

        const save = network.calls[0];
        assert.equal(target(save), address('wizard/save'));
        assert.equal(save?.url.searchParams.get('form_key'), FORM_KEY);
        await answer(save, 200, EXPIRED);

        const renewal = network.calls[1];
        assert.equal(target(renewal), SESSION);
        await answer(renewal, 200, sessionValues('second', 'second-key'));

        const item = network.calls[2];
        assert.equal(target(item), address('item/save', 'second'), 'the item goes to the renewed address');
        assert.equal(item?.url.searchParams.get('form_key'), 'second-key');
        await answer(item, 200, {
            rows: [{ code: 'alpha', enabled: true }, { code: 'beta', enabled: true }],
            refused: [],
        });

        assert.equal(network.calls.length, 3, 'the expired call is not repeated on its own');
        const strip = expiredStrip();
        assert.ok(screen.getByText('frame.save.partial'));
        const [row, ...others] = within(screen.getByRole('table')).getAllByRole('row')
            .filter((candidate) => within(candidate).queryAllByRole('cell').length > 0);
        assert.deepEqual(others, [], 'the stored item row left the list');
        const outcome = row?.querySelector('.admin-setup-wizard-review__outcome')?.textContent;
        assert.equal(outcome, 'frame.review.outcome.expired');
        assert.equal(footer(), 'frame.footer.unsaved.one', 'the edit is kept');

        fireEvent.click(within(strip).getByRole('button', { name: 'frame.action.retry' }));
        await act(settle);
        const retried = network.calls[3];
        assert.equal(target(retried), address('wizard/save', 'second'));
        assert.equal(retried?.url.searchParams.get('form_key'), 'second-key');
        assert.deepEqual(bodyOf(retried), { changes: [RENAME] }, 'only what is still pending');
        await answer(retried, 200, stored);

        assert.equal(network.calls.filter((call) => target(call) === SESSION).length, 1, 'one renewal');
        assert.ok(screen.getByText('frame.success.text'));
        assert.equal(footer(), 'frame.footer.all_saved');
        assert.deepEqual(shell.logger.errors, []);
    });

    it('renews from Retry once the person signed in, and sends nothing while the session is not valid', async () => {
        const network = recordingFetch();
        reviewOver(network, false);
        fireEvent.click(screen.getByRole('button', { name: 'frame.action.save_all' }));
        await act(settle);
        await answer(network.calls[0], 200, EXPIRED);
        await answer(network.calls[1], 200, EXPIRED);
        assert.equal(network.calls.length, 2);

        fireEvent.click(within(expiredStrip()).getByRole('button', { name: 'frame.action.retry' }));
        await act(settle);
        const busy = within(expiredStrip()).getByRole('button', { name: 'frame.action.retrying' });
        assert.equal(busy.getAttribute('aria-busy'), 'true');
        assert.equal(target(network.calls[2]), SESSION);
        await answer(network.calls[2], 200, EXPIRED);
        assert.equal(network.calls.length, 3, 'nothing is sent while the session is still not valid');
        assert.equal(footer(), 'frame.footer.unsaved.one', 'the edit is kept');

        fireEvent.click(within(expiredStrip()).getByRole('button', { name: 'frame.action.retry' }));
        await act(settle);
        await answer(network.calls[3], 200, sessionValues('third', 'third-key'));
        const retried = network.calls[4];
        assert.equal(target(retried), address('wizard/save', 'third'));
        assert.equal(retried?.url.searchParams.get('form_key'), 'third-key');
        assert.deepEqual(bodyOf(retried), { changes: [RENAME] });
        await answer(retried, 200, stored);
        assert.ok(screen.getByText('frame.success.text'));
        assert.equal(
            screen.getByRole('link', { name: 'frame.action.advanced' }).getAttribute('href'),
            address('config', 'third'),
            'the header\'s way out is the renewed session\'s',
        );
    });
});

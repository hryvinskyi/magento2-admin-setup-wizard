/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The frame's shared list of phrase keys (`Test/_contract/frame-phrases.json`) is exactly what the browser asks for.
 * The flows a person goes through — every state of the kit's fields at every kind of scope, the steps and their
 * statuses, leaving, the review with each kind of change, discarding, what holds a save back, every outcome of a
 * save and every way a request fails, the ended session, success, and a step that breaks — run with a translator
 * that records each phrase it reads and each one it lacks. Nothing may be missing, and every key of the list must
 * have been read by some flow.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/preact';
import type { JSX } from 'preact';
import {
    flagOf,
    itemEdit,
    OriginNotice,
    RequestError,
    requireSettingKey,
    requireStepId,
    SecretInput,
    SelectInput,
    SettingField,
    Switch,
    textOf,
    TextInput,
    useSetting,
    useWizard,
    type FieldControl,
    type RegisteredDraftItem,
    type RequestErrorKind,
    type SaveRequest,
    type SaveResponse,
    type SaveResult,
    type SettingBinding,
    type SettingKind,
    type StepContribution,
    type WizardAction,
    type WireChange,
} from '@hryvinskyi/admin-setup-wizard';
import { rowsItem, rowsServer, serveRows, type RowsState, type RowSwitch } from '../test/fake-items.ts';
import { deferred, recordingNavigator, recordingSettings, recordingTransports, settle } from '../test/fakes.ts';
import { itemId, key, scope, snapshotOf } from '../test/fixtures/ids.ts';
import { FRAME_PHRASE_KEYS, multiScopePageConfig } from '../test/fixtures/page-config.ts';
import { multiScopeState, withChanges, withSetting } from '../test/fixtures/wire-state.ts';
import { renderShell } from '../test/render-shell.tsx';
import { phraseLog, stepNamed } from '../test/wizard-harness.tsx';

afterEach(cleanup);

/** One log across every flow of this file. */
const log = phraseLog();

type RowsItem = RegisteredDraftItem<RowsState, RowSwitch>;

/** The control each kind of setting is drawn with, from the kit. */
const CONTROLS: {
    readonly [K in SettingKind]: (setting: SettingBinding, control: FieldControl) => JSX.Element
} = {
    flag: (setting, control) => (
        <Switch id={control.id} checked={flagOf(setting.value)} onChange={setting.set} disabled={control.disabled} />
    ),
    choice: (setting, control) => (
        <SelectInput
            id={control.id}
            value={textOf(setting.value)}
            options={setting.definition.options}
            onChange={setting.set}
            disabled={control.disabled}
        />
    ),
    text: (setting, control) => (
        <TextInput
            id={control.id}
            value={textOf(setting.value)}
            onInput={setting.set}
            onBlur={control.onBlur}
            disabled={control.disabled}
            invalid={control.invalid}
        />
    ),
    number: (setting, control) => (
        <TextInput
            id={control.id}
            value={textOf(setting.value)}
            onInput={setting.set}
            onBlur={control.onBlur}
            disabled={control.disabled}
            invalid={control.invalid}
        />
    ),
    secret: (setting, control) => (
        <SecretInput
            id={control.id}
            value={setting.value}
            onReplace={(text) => setting.set({ replace: text })}
            onKeep={setting.replacing ? setting.discard : undefined}
            onBlur={control.onBlur}
            disabled={control.disabled}
        />
    ),
};

function Field({ name, notice = false }: { readonly name: string; readonly notice?: boolean }): JSX.Element {
    const setting = useSetting(requireSettingKey(name));
    return (
        <>
            {notice ? <OriginNotice origin={setting.origin} onOverride={setting.override} /> : null}
            <SettingField setting={setting}>
                {(control) => CONTROLS[setting.definition.kind](setting, control)}
            </SettingField>
        </>
    );
}

const fieldsStep = (id: string, names: readonly string[], notice: string, extra: Partial<StepContribution> = {}) => ({
    ...stepNamed(id),
    component: (): JSX.Element => (
        <div>{names.map((name) => <Field key={name} name={name} notice={name === notice} />)}</div>
    ),
    ...extra,
});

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

const button = (name: string): HTMLElement => screen.getByRole('button', { name });
const stepper = (): HTMLElement => screen.getByRole('navigation', { name: 'frame.stepper.label' });
const visit = (title: string): void => {
    const name = new RegExp(`^${title.replaceAll('.', '\\.')}`);
    fireEvent.click(within(stepper()).getByRole('button', { name }));
};
const atScope = (id: string): void =>
    void fireEvent.change(screen.getByRole('combobox', { name: 'frame.scope.label' }), { target: { value: id } });
const type = (label: string, value: string): void =>
    void fireEvent.input(screen.getByLabelText(label), { target: { value } });

describe('the flows of the wizard, reading the frame\'s phrases', () => {
    it('walks every state of the fields at every kind of scope, the steps\' statuses and leaving', () => {
        const state = withSetting(
            withSetting(multiScopeState, 'layout', { values: { 'store:1': 'wide', 'store:2': 'wide' } }),
            'contact_host',
            { reach: 'default' },
        );
        const navigator = recordingNavigator(false);
        renderShell({ ...multiScopePageConfig, state }, {
            phraseLog: log,
            navigator,
            steps: [
                fieldsStep('basics', ['shop_name', 'notify_admin', 'reference_code', 'contact_host'], 'shop_name'),
                fieldsStep('display', ['layout'], ''),
                fieldsStep('remote', ['remote_enabled', 'retention_days', 'api_secret'], 'remote_enabled', {
                    attention: () => true,
                }),
                { ...stepNamed('sample'), skippable: true },
            ],
            plugins: [(sdk) => sdk.registerRequirement(requireSettingKey('shop_name'), () => true)],
        });

        type('shop_name', '');
        type('reference_code', 'not a reference');
        fireEvent.click(button('frame.action.continue'));
        type('shop_name', 'Shop');
        type('reference_code', 'REF-1');
        fireEvent.click(button('frame.action.continue'));
        fireEvent.click(button('frame.action.continue'));
        type('retention_days', '9999');
        fireEvent.click(button('frame.action.continue'));
        fireEvent.click(button('kit.secret.replace'));
        fireEvent.click(button('frame.action.continue'));
        type('api_secret', 'secret');
        type('retention_days', '30');
        fireEvent.click(button('frame.action.continue'));
        fireEvent.click(button('frame.action.skip'));
        fireEvent.click(button('frame.action.close'));
        assert.deepEqual(navigator.asked, ['frame.leave.confirm']);

        atScope('website:1');
        visit('step.basics.title');
        visit('step.remote.title');
        atScope('website:2');
        visit('step.basics.title');
        atScope('store:1');
        visit('step.display.title');
        visit('step.remote.title');
        fireEvent.click(button('frame.action.back'));
    });

    it('reviews every kind of change and saves it through every outcome', async () => {
        type Status = 'saved' | 'locked' | 'error' | 'refused';
        const rowOf = (change: WireChange) => ({ scope: scope(change.scope), key: key(change.key) });
        const RESULTS: { readonly [S in Status]: (change: WireChange) => SaveResult } = {
            saved: (change) => ({ ...rowOf(change), status: 'saved' }),
            locked: (change) => ({ ...rowOf(change), status: 'failed', reason: 'locked' }),
            error: (change) => ({ ...rowOf(change), status: 'failed', reason: 'error' }),
            refused: (change) => ({ ...rowOf(change), status: 'failed', reason: 'refused', message: null }),
        };
        const answering = (statusOf: (change: WireChange) => Status) => (request: SaveRequest): Promise<SaveResponse> =>
            Promise.resolve({
                results: request.changes.map((change) => RESULTS[statusOf(change)](change)),
                snapshot: snapshotOf(withChanges(
                    multiScopeState,
                    request.changes.filter((change) => statusOf(change) === 'saved'),
                )),
            });
        const mixed: Readonly<Record<string, Status>> = {
            notify_admin: 'saved',
            layout: 'locked',
            contact_host: 'error',
            api_secret: 'refused',
            density: 'saved',
        };
        let answer = (request: SaveRequest): Promise<SaveResponse> => answering(() => 'saved')(request);
        const settings = recordingSettings((request) => answer(request));

        const testServer = rowsServer(multiScopeState.items['test_item'] ?? {});
        const otherServer = rowsServer(multiScopeState.items['other_item'] ?? {});
        const transports = recordingTransports((call) => Promise.resolve(serveRows(
            call.item === itemId('test_item') ? testServer : otherServer,
            call.body,
        )));
        const testItem = rowsItem(itemId('test_item'));
        const otherOwn = rowsItem(itemId('other_item'));
        let otherMode: 'keep' | 'fail' | 'store' = 'keep';
        const otherItem: RowsItem = {
            ...otherOwn,
            // 'keep': the endpoint answers it stored the row, but the item still lists it, so the row says "saved".
            send: async (sent, transport, signal) => {
                if (otherMode === 'fail') {
                    throw new RequestError('network');
                }
                const settlement = await otherOwn.send(sent, transport, signal);
                return otherMode === 'keep' ? (current) => ({ cell: current, refused: new Map() }) : settlement;
            },
        };
        type Typed = string | boolean | { readonly replace: string };
        const at = (where: string, name: string, value: Typed): WizardAction =>
            ({ type: 'set', scope: scope(where), key: key(name), value });

        renderShell(multiScopePageConfig, {
            phraseLog: log,
            settings,
            itemTransports: transports.transports,
            steps: [
                stepNamed('basics'),
                stepNamed('remote'),
                probeStep({
                    edits: [
                        at('default', 'notify_admin', false),
                        at('website:1', 'reference_code', 'not a reference'),
                        { type: 'inherit', scope: scope('store:3'), key: key('density') },
                        at('default', 'api_secret', { replace: 'secret' }),
                        at('default', 'contact_host', 'example.com'),
                        at('store:1', 'layout', 'compact'),
                        { type: 'editItem', edit: itemEdit(testItem, { code: 'beta', enabled: true }) },
                        { type: 'editItem', edit: itemEdit(otherItem, { code: 'gamma', enabled: true }) },
                    ],
                    one: [at('default', 'shop_name', 'Renamed')],
                }),
            ],
            plugins: [(sdk) => {
                sdk.registerDraftItem(testItem);
                sdk.registerDraftItem(otherItem);
            }],
            step: requireStepId('review'),
        });
        assert.ok(screen.getByText('frame.review.nothing.title'));

        visit('step.sample.title');
        fireEvent.click(button('edits'));
        fireEvent.click(button('frame.action.continue'));
        const blocked = screen.getAllByRole('row').find((row) => row.textContent?.startsWith('reference_code'));
        assert.ok(blocked !== undefined);
        fireEvent.click(within(blocked).getByRole('button', { name: 'frame.review.discard_row' }));
        fireEvent.click(button('frame.review.discard_all'));
        fireEvent.click(button('frame.review.discard_all.no'));

        const held = deferred<SaveResponse>();
        answer = () => held.promise;
        fireEvent.click(button('frame.action.save_all'));
        testServer.refuse.add('beta');
        await act(async () => {
            held.resolve(await answering((change) => mixed[change.key] ?? 'saved')({
                changes: settings.calls[0]?.changes ?? [],
            }));
            await settle();
        });
        assert.ok(screen.getByText('frame.save.partial'));

        const kinds: readonly RequestErrorKind[] = ['network', 'timeout', 'rejected', 'forbidden', 'server', 'expired'];
        for (const kind of kinds) {
            answer = () => Promise.reject(new RequestError(kind));
            fireEvent.click(button('frame.action.save_all'));
            await act(settle);
            assert.ok(screen.getByText(`frame.request.${kind}`));
        }
        fireEvent.click(button('frame.action.retry'));
        assert.ok(button('frame.action.retrying'));
        await act(settle);

        answer = answering(() => 'refused');
        otherMode = 'fail';
        fireEvent.click(button('frame.action.save_all'));
        await act(settle);
        assert.ok(screen.getByText('frame.save.none'));

        answer = answering(() => 'saved');
        testServer.refuse.clear();
        otherMode = 'store';
        fireEvent.click(button('frame.action.save_all'));
        await act(settle);
        assert.ok(screen.getByRole('heading', { level: 3, name: 'frame.success.count.other' }));

        visit('step.sample.title');
        fireEvent.click(button('one'));
        fireEvent.click(button('frame.action.continue'));
        fireEvent.click(button('frame.action.save_all'));
        await act(settle);
        assert.ok(screen.getByRole('heading', { level: 3, name: 'frame.success.count.one' }));
    });

    it('holds an item saved last behind a failed request, then saves it alone, at no scope', async () => {
        let failing = true;
        const settings = recordingSettings((request) => (failing
            ? Promise.reject(new RequestError('network'))
            : Promise.resolve({
                results: request.changes.map((change): SaveResult => ({ scope: scope(change.scope), key: key(change.key), status: 'saved' })),
                snapshot: snapshotOf(withChanges(multiScopeState, request.changes)),
            })));
        const server = rowsServer(multiScopeState.items['other_item'] ?? {});
        const transports = recordingTransports((call) => Promise.resolve(serveRows(server, call.body)));
        const live = rowsItem(itemId('other_item'), undefined, { saveOrder: 'last' });
        renderShell(multiScopePageConfig, {
            phraseLog: log,
            settings,
            itemTransports: transports.transports,
            steps: [
                stepNamed('basics'),
                probeStep({
                    edits: [
                        { type: 'set', scope: scope('default'), key: key('notify_admin'), value: false },
                        { type: 'editItem', edit: itemEdit(live, { code: 'gamma', enabled: true }) },
                    ],
                }),
            ],
            plugins: [(sdk) => sdk.registerDraftItem(live)],
            step: requireStepId('sample'),
        });
        fireEvent.click(button('edits'));
        fireEvent.click(button('frame.action.continue'));
        fireEvent.click(button('frame.action.save_all'));
        await act(settle);
        assert.ok(screen.getByText('frame.review.outcome.held'));

        failing = false;
        const settingRow = screen.getAllByRole('row').find((row) => row.textContent?.startsWith('notify_admin'));
        assert.ok(settingRow !== undefined);
        fireEvent.click(within(settingRow).getByRole('button', { name: 'frame.review.discard_row' }));
        fireEvent.click(button('frame.action.save_all'));
        await act(settle);
        assert.ok(screen.getByText('frame.success.scopes.none'));
    });

    it('says a step that breaks could not be shown', () => {
        const Broken = (): JSX.Element => {
            throw new Error('render bug');
        };
        renderShell(multiScopePageConfig, {
            phraseLog: log,
            steps: [{ ...stepNamed('basics'), component: Broken }],
        });
        assert.ok(screen.getByText('frame.step.failed'));
    });

    it('lacked no phrase, and read every key of the shared list', () => {
        assert.deepEqual([...log.missing].sort(), [], 'every phrase the flows read is in the shared list');
        const frameKeys = [...log.asked].filter((asked) => asked.startsWith('frame.')).sort();
        assert.deepEqual(frameKeys.filter((asked) => !FRAME_PHRASE_KEYS.includes(asked)), [], 'nothing outside it');
        assert.deepEqual(FRAME_PHRASE_KEYS.filter((listed) => !log.asked.has(listed)), [], 'nothing spare in it');
    });
});

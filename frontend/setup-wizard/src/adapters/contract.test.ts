/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import type { SaveRequest } from '../domain/diff.ts';
import { itemId, key, scope } from '../test/fixtures/ids.ts';
import { multiScopeState, withField } from '../test/fixtures/wire-state.ts';
import { parseSaveResponse, parseSession, parseState } from './contract.ts';
import { ContractError, isContractError, jsonObject } from '@hryvinskyi/admin-ui';

/** The state document the server side commits as its contract: what its state provider answers, field for field. */
const CONTRACT: unknown = JSON.parse(readFileSync(new URL('../../../../Test/_contract/wizard-state.json', import.meta.url), 'utf8'));

function refusedAt(parse: () => unknown, path: string): void {
    assert.throws(parse, (error: unknown) => {
        assert.ok(error instanceof ContractError, `expected a ContractError, got ${String(error)}`);
        assert.equal(error.path, path);
        return true;
    });
}

describe('the server\'s state document', () => {
    const state = parseState(CONTRACT);

    it('reads the scope tree, in the server\'s order, with a domain only where one is sent', () => {
        assert.deepEqual(state.tree.scopes.map((item) => item.id), ['default', 'website:1', 'store:1', 'store:2', 'website:2', 'store:3']);
        assert.deepEqual(state.tree.get(scope('website:1')), {
            id: 'website:1', type: 'website', name: 'Main Website', code: 'base', domain: 'shop.test', parent: 'default',
        });
        assert.equal('domain' in state.tree.get(scope('store:1')), false);
        assert.deepEqual(state.tree.chain(scope('store:3')), ['store:3', 'website:2', 'default']);
    });

    it('reads every setting into its definition, built-in default, stored values and locks, in the server\'s order', () => {
        assert.deepEqual([...state.settings.keys()], ['enabled', 'layout', 'reference', 'batch_size', 'access_key']);

        const enabled = state.settings.get(key('enabled'));
        assert.deepEqual(
            [enabled?.definition.kind, enabled?.definition.step, enabled?.definition.reach, enabled?.builtIn],
            ['flag', 'basics', 'store', true],
        );
        assert.deepEqual([...(enabled?.stored ?? [])], [['store:1', false]]);
        assert.deepEqual(enabled?.definition.options, [{ value: '1', label: 'Yes' }, { value: '0', label: 'No' }]);

        const reference = state.settings.get(key('reference'))?.definition;
        assert.equal(reference?.path, 'test_section/general/reference');
        assert.equal(reference?.caseInsensitive, true);
        assert.equal(reference?.pattern?.test('REF-ONE'), true);
        assert.equal(reference?.pattern?.test('REF ONE'), false);
        assert.equal(state.settings.get(key('reference'))?.locks.get(scope('website:2')), 'Fixed by the deployment configuration.');
        assert.deepEqual([...(state.settings.get(key('reference'))?.stored ?? [])], [
            ['default', 'REF-ONE'], ['website:1', 'REF-TWO'], ['website:2', 'REF-LOCKED'],
        ]);

        const batch = state.settings.get(key('batch_size'));
        assert.deepEqual([batch?.definition.kind, batch?.definition.reach, batch?.definition.min, batch?.definition.max], ['number', 'default', 1, 500]);
        assert.equal(batch?.builtIn, '25');
        assert.equal(state.settings.get(key('layout'))?.definition.caseInsensitive, false, 'absent means false');
        assert.equal(state.settings.get(key('layout'))?.definition.pattern, undefined);
    });

    it('reads a secret as whether it is set, and nothing else', () => {
        const secret = state.settings.get(key('access_key'));
        assert.deepEqual(secret?.builtIn, { set: false });
        assert.deepEqual([...(secret?.stored ?? [])], [['default', { set: true }], ['website:1', { set: false }]]);
    });

    it('keeps each item\'s slice as the JSON it is, for the item to read', () => {
        assert.deepEqual([...state.items.keys()], ['test_item', 'blank_item']);
        assert.deepEqual(state.items.get(itemId('test_item')), {
            rows: [{ code: 'one', enabled: true }, { code: 'two', enabled: false }],
        });
        assert.deepEqual(state.items.get(itemId('blank_item')), {});
    });

    it('treats an optional field sent as null like one left out', () => {
        const parsed = parseState(withField(CONTRACT, ['scopes', 1, 'domain'], null));
        assert.equal('domain' in parsed.tree.get(scope('website:1')), false);
    });

    it('reads a state of the default scope alone, with no items', () => {
        const single = parseState({ scopes: [{ id: 'default', type: 'default', name: 'Default', code: '', parent: null }], settings: [], items: {} });
        assert.deepEqual(single.tree.scopes.map((item) => item.id), ['default']);
        assert.equal(single.items.size, 0);
    });

    const broken: readonly [string, readonly (string | number)[], unknown, string][] = [
        ['a root that is no object', [], null, '$'],
        ['no scopes', ['scopes'], undefined, '$.scopes'],
        ['a scope tree with a dangling parent', ['scopes', 2, 'parent'], 'website:9', '$.scopes'],
        ['a scope whose type contradicts its id', ['scopes', 1, 'type'], 'store', '$.scopes'],
        ['an unknown scope id form', ['scopes', 1, 'id'], 'websites:1', '$.scopes[1].id'],
        ['a scope id numbered zero', ['scopes', 2, 'id'], 'store:0', '$.scopes[2].id'],
        ['a scope without a name', ['scopes', 0, 'name'], undefined, '$.scopes[0].name'],
        ['a domain that is no text', ['scopes', 1, 'domain'], 5, '$.scopes[1].domain'],
        ['settings that are no list', ['settings'], {}, '$.settings'],
        ['an unknown setting kind', ['settings', 1, 'kind'], 'colour', '$.settings[1].kind'],
        ['a malformed setting key', ['settings', 0, 'key'], 'Enabled', '$.settings[0].key'],
        ['a setting key used twice', ['settings', 1, 'key'], 'enabled', '$.settings[1].key'],
        ['a malformed step id', ['settings', 1, 'step'], 'Basic step', '$.settings[1].step'],
        ['an unknown reach', ['settings', 1, 'reach'], 'global', '$.settings[1].reach'],
        ['an empty path', ['settings', 1, 'path'], ' ', '$.settings[1].path'],
        ['a pattern that does not compile', ['settings', 2, 'pattern', 'source'], '(', '$.settings[2].pattern'],
        ['a pattern with the global flag', ['settings', 2, 'pattern', 'flags'], 'g', '$.settings[2].pattern'],
        ['a minimum that is no number', ['settings', 3, 'min'], '1', '$.settings[3].min'],
        ['a case flag that is no boolean', ['settings', 2, 'caseInsensitive'], 'yes', '$.settings[2].caseInsensitive'],
        ['options that are no list', ['settings', 1, 'options'], {}, '$.settings[1].options'],
        ['an option without a label', ['settings', 1, 'options', 0, 'label'], undefined, '$.settings[1].options[0].label'],
        ['a flag stored as text', ['settings', 0, 'builtIn'], '1', '$.settings[0].builtIn'],
        ['no stored values', ['settings', 0, 'values'], undefined, '$.settings[0].values'],
        ['a secret sent in clear', ['settings', 4, 'values', 'default'], 'hunter2', '$.settings[4].values["default"]'],
        ['a secret carrying a value', ['settings', 4, 'values', 'default'], { set: true, value: 'hunter2' }, '$.settings[4].values["default"].value'],
        ['a built-in secret carrying a value', ['settings', 4, 'builtIn'], { set: false, value: '' }, '$.settings[4].builtIn.value'],
        ['a value of a scope outside the tree', ['settings', 1, 'values', 'store:9'], 'wide', '$.settings[1].values["store:9"]'],
        ['a value under an unknown scope id form', ['settings', 1, 'values', 'site:1'], 'wide', '$.settings[1].values["site:1"]'],
        ['a value below the setting\'s reach', ['settings', 3, 'values', 'website:1'], '5', '$.settings[3].values["website:1"]'],
        ['a lock that is no text', ['settings', 2, 'locks', 'website:2'], true, '$.settings[2].locks["website:2"]'],
        ['no items', ['items'], undefined, '$.items'],
        ['items that are a list', ['items'], [], '$.items'],
        ['an item under a malformed id', ['items', 'Test-Item'], {}, '$.items["Test-Item"]'],
        ['an item slice that is no object', ['items', 'blank_item'], [], '$.items["blank_item"]'],
    ];
    for (const [name, path, value, expected] of broken) {
        it(`refuses ${name}, naming ${expected}`, () => {
            refusedAt(() => parseState(path.length === 0 ? value : withField(CONTRACT, path, value)), expected);
        });
    }

    it('parses under a given path, as a save answer does', () => {
        refusedAt(() => parseState({ scopes: [], settings: [], items: {} }, '$.state'), '$.state.scopes');
    });

    it('reads the test fixture the other tests start from', () => {
        assert.equal(parseState(multiScopeState).settings.size, multiScopeState.settings.length);
    });
});

describe('session values', () => {
    const answer = {
        formKey: 'renewed-key',
        endpoints: {
            save: 'https://admin.test/wizard/save/id/test/key/new/',
            session: 'https://admin.test/wizard/session/id/test/',
            items: { test_item: { save: 'https://admin.test/rows/save/key/new/' } },
        },
        links: {
            advanced: { default: 'https://admin.test/config/key/new/', 'website:1': 'https://admin.test/config/website/1/key/new/' },
            close: { default: 'https://admin.test/close/key/new/' },
        },
    };

    it('reads the form key, the endpoints, each item\'s endpoints and the links', () => {
        const session = parseSession(answer);
        assert.equal(session.formKey, 'renewed-key');
        assert.equal(session.endpoints.save, answer.endpoints.save);
        assert.equal(session.endpoints.session, answer.endpoints.session);
        assert.equal(session.endpoints.items.get(itemId('test_item'))?.get('save'), 'https://admin.test/rows/save/key/new/');
        assert.equal(session.links.advanced.get(scope('website:1')), 'https://admin.test/config/website/1/key/new/');
        assert.equal(session.links.close.has(scope('store:3')), false, 'a scope without a link has none');
    });

    it('reads a wizard with no items', () => {
        assert.equal(parseSession(withField(answer, ['endpoints', 'items'], {})).endpoints.items.size, 0);
    });

    const broken: readonly [string, readonly (string | number)[], unknown, string][] = [
        ['an empty form key', ['formKey'], '', '$.formKey'],
        ['no save endpoint', ['endpoints', 'save'], undefined, '$.endpoints.save'],
        ['no session endpoint', ['endpoints', 'session'], undefined, '$.endpoints.session'],
        ['no item endpoints', ['endpoints', 'items'], undefined, '$.endpoints.items'],
        ['an item under a malformed id', ['endpoints', 'items', 'Rows'], {}, '$.endpoints.items["Rows"]'],
        ['a malformed endpoint name', ['endpoints', 'items', 'test_item', 'Save Now'], 'x', '$.endpoints.items["test_item"]["Save Now"]'],
        ['an empty endpoint address', ['endpoints', 'items', 'test_item', 'save'], '', '$.endpoints.items["test_item"]["save"]'],
        ['no close links', ['links', 'close'], undefined, '$.links.close'],
        ['a link under a malformed scope id', ['links', 'advanced', 'site 1'], 'x', '$.links.advanced["site 1"]'],
    ];
    for (const [name, path, value, expected] of broken) {
        it(`refuses ${name}, naming ${expected}`, () => {
            refusedAt(() => parseSession(withField(answer, path, value)), expected);
        });
    }

    it('refuses the admin\'s signed-out answer', () => {
        refusedAt(() => parseSession({ ajaxExpired: 1, ajaxRedirect: 'https://admin.test/' }), '$.endpoints');
    });
});

describe('settings save answer', () => {
    const request: SaveRequest = {
        changes: [
            { scope: 'default', key: 'enabled', op: 'set', value: false },
            { scope: 'website:1', key: 'reference', op: 'inherit' },
            { scope: 'website:2', key: 'reference', op: 'set', value: 'REF-NEW' },
            { scope: 'store:1', key: 'layout', op: 'set', value: 'wide' },
        ],
    };
    const results = [
        { scope: 'default', key: 'enabled', status: 'saved' },
        { scope: 'website:1', key: 'reference', status: 'failed', reason: 'refused', message: 'Not a reference.' },
        { scope: 'website:2', key: 'reference', status: 'failed', reason: 'locked' },
        { scope: 'store:1', key: 'layout', status: 'failed', reason: 'error' },
    ];
    const answer = { results, state: CONTRACT };

    it('reads one result per change, in order, and the snapshot after the save', () => {
        const parsed = parseSaveResponse(answer, request);
        assert.deepEqual(parsed.results, [
            { scope: 'default', key: 'enabled', status: 'saved' },
            { scope: 'website:1', key: 'reference', status: 'failed', reason: 'refused', message: 'Not a reference.' },
            { scope: 'website:2', key: 'reference', status: 'failed', reason: 'locked' },
            { scope: 'store:1', key: 'layout', status: 'failed', reason: 'error' },
        ]);
        assert.equal(parsed.snapshot.tree.scopes.length, 6);
    });

    it('reads a refusal without a message', () => {
        const parsed = parseSaveResponse(withField(answer, ['results', 1, 'message'], undefined), request);
        assert.deepEqual(parsed.results[1], { scope: 'website:1', key: 'reference', status: 'failed', reason: 'refused', message: null });
    });

    const broken: readonly [string, readonly (string | number)[], unknown, string][] = [
        ['no snapshot', ['state'], undefined, '$.state'],
        ['results that are no list', ['results'], {}, '$.results'],
        ['a result missing', ['results', 3], undefined, '$.results'],
        ['a result for another scope', ['results', 0, 'scope'], 'website:1', '$.results[0].scope'],
        ['a result for another setting', ['results', 0, 'key'], 'layout', '$.results[0].key'],
        ['an unknown status', ['results', 0, 'status'], 'maybe', '$.results[0].status'],
        ['an unknown reason', ['results', 2, 'reason'], 'busy', '$.results[2].reason'],
        ['a message beside a lock', ['results', 2, 'message'], 'Locked.', '$.results[2].message'],
        ['a message that is no text', ['results', 1, 'message'], 5, '$.results[1].message'],
    ];
    for (const [name, path, value, expected] of broken) {
        it(`refuses ${name}, naming ${expected}`, () => {
            const changed = path[0] === 'results' && path.length === 2 && value === undefined
                ? { results: results.slice(0, 3), state: CONTRACT }
                : withField(answer, path, value);
            refusedAt(() => parseSaveResponse(changed, request), expected);
        });
    }
});

describe('readers', () => {
    it('name the path of a value inside plain JSON that is not JSON', () => {
        refusedAt(() => jsonObject({ list: [1, { deep: Number.POSITIVE_INFINITY }] }, '$'), '$["list"][1]["deep"]');
        assert.deepEqual(jsonObject({ a: [1, 'b', null, { c: true }] }, '$'), { a: [1, 'b', null, { c: true }] });
    });

    it('recognise a contract error by its name and shape', () => {
        assert.equal(isContractError(new ContractError('$', 'an object')), true);
        assert.equal(isContractError(new Error('$: expected an object')), false);
    });
});

/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * Wizard states as the server prints them, for tests at every level. A setting's label is its key and an option's
 * label is `<setting>.<value>`, so a test that finds something by its text reads the key.
 *
 * `multiScopeState`: the default scope, two websites, three store views; stored rows at each level; one deployment
 * lock; one secret that is set; three steps (`basics`, `display`, and `remote` with website-only settings); two
 * draft items. `defaultOnlyState`: a wizard that offers the default scope alone.
 */
import type { WireChange } from '../../domain/diff.ts';
import type { JsonObject } from '@hryvinskyi/admin-ui';
import type { WireScope, WireSetting, WireState } from '../../adapters/contract.ts';

export function deepFreeze<T>(value: T): T {
    if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
        Object.freeze(value);
        for (const item of Object.values(value)) {
            deepFreeze(item);
        }
    }
    return value;
}

/** The lock message the deployment configuration reports for `rounding` at `website:1`. */
export const LOCK_MESSAGE = 'lock.deployment';

const PATTERNS = {
    reference: { source: '^REF-[A-Z0-9]+$', flags: '' },
    host: {
        source: '^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$',
        flags: 'i',
    },
};

const options = (key: string, values: readonly string[]): WireSetting['options'] =>
    values.map((value) => ({ value, label: `${key}.${value}` }));

type SettingSeed = Omit<WireSetting, 'label' | 'options' | 'values' | 'locks'>
    & Partial<Pick<WireSetting, 'options' | 'values' | 'locks'>>;

const setting = (seed: SettingSeed): WireSetting => ({ label: seed.key, options: [], values: {}, locks: {}, ...seed });

const MULTI_SCOPES: readonly WireScope[] = [
    { id: 'default', type: 'default', name: 'scope.default', code: '', parent: null },
    { id: 'website:1', type: 'website', name: 'scope.main', code: 'main', domain: 'www.example.com', parent: 'default' },
    { id: 'store:1', type: 'store', name: 'scope.main_en', code: 'main_en', parent: 'website:1' },
    { id: 'store:2', type: 'store', name: 'scope.main_fr', code: 'main_fr', parent: 'website:1' },
    { id: 'website:2', type: 'website', name: 'scope.second', code: 'second', domain: 'second.example.com', parent: 'default' },
    { id: 'store:3', type: 'store', name: 'scope.second_en', code: 'second_en', parent: 'website:2' },
];

const ITEMS: Readonly<Record<string, JsonObject>> = {
    test_item: { rows: [{ code: 'alpha', enabled: true }, { code: 'beta', enabled: false }] },
    other_item: { rows: [{ code: 'gamma', enabled: false }] },
};

export const multiScopeState: WireState = deepFreeze({
    scopes: MULTI_SCOPES,
    settings: [
        setting({ key: 'notify_admin', path: 'test_section/general/notify_admin', kind: 'flag', step: 'basics', reach: 'store', builtIn: false, values: { default: true } }),
        setting({ key: 'shop_name', path: 'test_section/general/shop_name', kind: 'text', step: 'basics', reach: 'store', builtIn: '', values: { default: 'Main shop', 'website:2': 'Second shop' } }),
        setting({ key: 'reference_code', path: 'test_section/general/reference_code', kind: 'text', step: 'basics', reach: 'store', pattern: PATTERNS.reference, caseInsensitive: true, builtIn: '' }),
        setting({ key: 'contact_host', path: 'test_section/general/contact_host', kind: 'text', step: 'basics', reach: 'store', pattern: PATTERNS.host, builtIn: '' }),
        setting({ key: 'layout', path: 'test_section/display/layout', kind: 'choice', step: 'display', reach: 'store', options: options('layout', ['compact', 'wide']), builtIn: 'compact', values: { 'store:1': 'wide' } }),
        setting({ key: 'sort_order', path: 'test_section/display/sort_order', kind: 'choice', step: 'display', reach: 'store', options: options('sort_order', ['', 'name']), builtIn: '', values: { 'website:2': 'name' } }),
        setting({ key: 'show_badge', path: 'test_section/display/show_badge', kind: 'flag', step: 'display', reach: 'store', builtIn: true }),
        setting({ key: 'rounding', path: 'test_section/display/rounding', kind: 'choice', step: 'display', reach: 'store', options: options('rounding', ['up', 'down']), builtIn: 'up', values: { 'website:1': 'down' }, locks: { 'website:1': LOCK_MESSAGE } }),
        setting({ key: 'density', path: 'test_section/display/density', kind: 'choice', step: 'display', reach: 'store', options: options('density', ['normal', 'tight']), builtIn: 'normal', values: { 'store:3': 'tight' } }),
        setting({ key: 'remote_enabled', path: 'test_section/remote/enabled', kind: 'flag', step: 'remote', reach: 'website', builtIn: false }),
        setting({ key: 'retention_days', path: 'test_section/remote/retention_days', kind: 'number', step: 'remote', reach: 'website', min: 1, max: 730, builtIn: '395', values: { 'website:2': '30' } }),
        setting({ key: 'api_secret', path: 'test_section/remote/api_secret', kind: 'secret', step: 'remote', reach: 'website', builtIn: { set: false }, values: { default: { set: true } } }),
    ],
    items: ITEMS,
});

export const defaultOnlyState: WireState = deepFreeze({
    scopes: [{ id: 'default', type: 'default', name: 'scope.default', code: '', parent: null }],
    settings: [
        setting({ key: 'notify_admin', path: 'test_section/general/notify_admin', kind: 'flag', step: 'basics', reach: 'default', builtIn: false }),
        setting({ key: 'shop_name', path: 'test_section/general/shop_name', kind: 'text', step: 'basics', reach: 'default', builtIn: '', values: { default: 'Main shop' } }),
        setting({ key: 'retention_days', path: 'test_section/remote/retention_days', kind: 'number', step: 'remote', reach: 'store', min: 1, max: 730, builtIn: '395' }),
        setting({ key: 'api_secret', path: 'test_section/remote/api_secret', kind: 'secret', step: 'remote', reach: 'default', builtIn: { set: false }, locks: {} }),
    ],
    items: { test_item: ITEMS['test_item'] ?? {} },
});

/** A copy of `state` with one setting's fields replaced (stored rows, locks, reach, pattern …). */
export function withSetting(state: WireState, key: string, patch: Partial<WireSetting>): WireState {
    return deepFreeze({ ...state, settings: state.settings.map((item) => (item.key === key ? { ...item, ...patch } : item)) });
}

/**
 * The state a server holds after storing `changes`: a set gives the scope its own value, an inherit removes it. A
 * secret's replacement text is stored as a secret that is set.
 */
export function withChanges(state: WireState, changes: readonly WireChange[]): WireState {
    const settings = state.settings.map((item) => {
        const values: Record<string, WireSetting['values'][string]> = { ...item.values };
        for (const change of changes.filter((candidate) => candidate.key === item.key)) {
            if (change.op === 'inherit') {
                delete values[change.scope];
            } else {
                values[change.scope] = item.kind === 'secret' ? { set: change.value !== '' } : change.value;
            }
        }
        return { ...item, values };
    });
    return deepFreeze({ ...state, settings });
}

/**
 * A deep copy of `value` with the field at `path` replaced by `replacement` (or removed when it is undefined), for
 * tests that break one field and expect a parser to refuse it. The result is deliberately untyped.
 */
export function withField(value: unknown, path: readonly (string | number)[], replacement: unknown): unknown {
    const copy: unknown = JSON.parse(JSON.stringify(value));
    let parent: unknown = copy;
    for (const step of path.slice(0, -1)) {
        parent = typeof parent === 'object' && parent !== null ? Reflect.get(parent, step) : undefined;
    }
    const last = path[path.length - 1];
    if (typeof parent !== 'object' || parent === null || last === undefined) {
        throw new TypeError(`No field at ${path.join('.')}`);
    }
    if (replacement === undefined) {
        Reflect.deleteProperty(parent, last);
    } else {
        Reflect.set(parent, last, replacement);
    }
    return copy;
}

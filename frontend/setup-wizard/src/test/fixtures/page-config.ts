/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * Page configurations for tests at every level.
 *
 * `contractPageConfig()` is the module's canonical page configuration document, the one the server side builds and
 * pins (`Test/_contract/page-config.json`), read fresh for each call: a shared fixture of both sides, so a test that
 * parses it proves the browser accepts what the server prints.
 *
 * `multiScopePageConfig` wraps the multi-scope state of `wire-state.ts` the way the server would print it: endpoints
 * for both draft items (`test_item` has a `lookup` endpoint besides its `save`), links at two scopes, and a phrase for
 * every key of the frame's shared list and of the test steps, each phrase its own key.
 */
import { readFileSync } from 'node:fs';
import type { WirePageConfig } from '../../adapters/page-config.ts';
import type { WireState } from '../../adapters/contract.ts';
import { deepFreeze, multiScopeState } from './wire-state.ts';

const CONTRACT = new URL('../../../../../Test/_contract/page-config.json', import.meta.url);
const FRAME_PHRASES_CONTRACT = new URL('../../../../../Test/_contract/frame-phrases.json', import.meta.url);

export function contractPageConfig(): unknown {
    const value: unknown = JSON.parse(readFileSync(CONTRACT, 'utf8'));
    return value;
}

/**
 * Every phrase key of the frame the browser side asks the translator for — the kit, the shell, the hooks — read from
 * the module's shared fixture `Test/_contract/frame-phrases.json` (`{"keys": [...]}`, sorted), which the server's
 * frame contribution is held to as well. A text that depends on a count is listed in each form the frame asks for
 * (`.one`, `.other`). The two phrases only the server's page template prints, `frame.loading` and `frame.failed`
 * (the loading line and the failure text, both printed before any script runs), are the template's and not listed.
 */
export const FRAME_PHRASE_KEYS: readonly string[] = readFrameKeys();

function readFrameKeys(): readonly string[] {
    const value: unknown = JSON.parse(readFileSync(FRAME_PHRASES_CONTRACT, 'utf8'));
    const keys: unknown = typeof value === 'object' && value !== null ? Reflect.get(value, 'keys') : undefined;
    if (!Array.isArray(keys) || !keys.every((key: unknown): key is string => typeof key === 'string')) {
        throw new Error(`${FRAME_PHRASES_CONTRACT.pathname}: expected {"keys": [string, ...]}`);
    }
    return Object.freeze([...keys]);
}

/** Every phrase key the frame and the test steps read. */
export const PHRASE_KEYS: readonly string[] = [
    ...FRAME_PHRASE_KEYS,
    'step.basics.title',
    'step.display.title',
    'step.remote.title',
    'step.review.title',
    'step.sample.title',
];

/** Each key as its own text, so a test that finds something by its text reads the key. */
export const phrasesOf = (keys: readonly string[]): Readonly<Record<string, string>> =>
    Object.fromEntries(keys.map((key) => [key, key]));

export const FORM_KEY = 'form-key-fixture';

/** The server's address of one endpoint, carrying the secret key of the session `session`. */
export const address = (path: string, session = 'first'): string => `https://admin.test/admin/${path}/key/${session}/`;

export type WireSessionValues = Pick<WirePageConfig, 'formKey' | 'endpoints' | 'links'>;

/** The session values the server answers for the session `session`. */
export function sessionValues(session: string, formKey: string): WireSessionValues {
    return {
        formKey,
        endpoints: {
            save: address('wizard/save', session),
            session: 'https://admin.test/admin/wizard/session/id/test_wizard/',
            items: {
                test_item: { save: address('item/save', session), lookup: address('item/lookup', session) },
                other_item: { save: address('other/save', session) },
            },
        },
        links: {
            advanced: { default: address('config', session), 'website:1': address('config/website/1', session) },
            close: { default: address('dashboard', session), 'website:1': address('dashboard/website/1', session) },
        },
    };
}

/** A page configuration around `state`, with `patch` laid over it. */
export function pageConfigOf(state: WireState, patch: Partial<WirePageConfig> = {}): WirePageConfig {
    return deepFreeze({
        wizard: { id: 'test_wizard', title: 'wizard.title', breadcrumbs: ['Stores', 'Test feature', 'Setup'], icon: 'sliders', reach: 'store' },
        ...sessionValues('first', FORM_KEY),
        locale: 'en_US',
        phrases: phrasesOf(PHRASE_KEYS),
        plugins: [],
        initialScope: 'default',
        state,
        extensions: {},
        ...patch,
    });
}

export const multiScopePageConfig: WirePageConfig = pageConfigOf(multiScopeState);

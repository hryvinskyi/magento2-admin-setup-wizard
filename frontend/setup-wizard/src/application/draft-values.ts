/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The unsaved values a request sends so the server can show what they would do (a connection test, a sample)
 * without storing anything: the value that applies at the view's scope once the edits apply.
 *
 * A secret is sent only when the draft replaces it. The browser never holds a stored secret, so leaving it out
 * tells the server to use the one it has.
 */
import type { SettingKey } from '../domain/setting.ts';
import type { SettingsView } from '../domain/view.ts';

/** A draft value as a request carries it: a flag, or text (a secret's replacement included). */
export type WireDraftValue = boolean | string;

/**
 * Key → draft value for each key the view holds. A key the state does not hold is left out, and so is a secret the
 * draft does not replace.
 */
export function draftValues(view: SettingsView, keys: readonly SettingKey[]): Readonly<Record<string, WireDraftValue>> {
    const values: Record<string, WireDraftValue> = {};
    for (const key of keys) {
        const value = view.value(key);
        if (value === undefined) {
            continue;
        }
        if (typeof value !== 'object') {
            values[key] = value;
            continue;
        }
        if ('replace' in value) {
            values[key] = value.replace;
        }
    }
    return values;
}

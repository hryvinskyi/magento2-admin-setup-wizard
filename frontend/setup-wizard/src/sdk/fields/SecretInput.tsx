/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * A secret setting's input, drawn by the admin UI kit's secret input from the value the setting holds.
 *
 * The server only ever says whether a secret is stored (`{set}`), never the secret; a person typing a new one makes
 * the value `{replace}`. A stored secret shows as the kit's mask with Replace, which starts typing a new one. While a
 * new one is typed over a stored one, "Keep the stored secret" takes the replacement back — offered when the caller
 * passes `onKeep`, which a step does while the setting is being replaced. Whatever is typed goes out once with the
 * save and is never read back.
 */
import type { JSX } from 'preact';
import { SecretInput as KitSecretInput, type ControlWidth } from '@hryvinskyi/admin-ui';
import type { SettingValue } from '../../domain/setting.ts';

export interface SecretInputProps {
    readonly id: string;
    /** The secret as the setting holds it: whether one is stored, or the replacement being typed. */
    readonly value: SettingValue;
    /** The replacement text; `''` starts a replacement of a stored secret. */
    readonly onReplace: (text: string) => void;
    /** Takes a replacement back, keeping the stored secret; offered only while one is being replaced. */
    readonly onKeep?: (() => void) | undefined;
    readonly onBlur?: (() => void) | undefined;
    readonly disabled?: boolean | undefined;
    readonly invalid?: boolean | undefined;
    readonly describedBy?: string | undefined;
    readonly width?: ControlWidth | undefined;
}

/** What the kit's input is told: whether a secret is stored, and what is typed over it. */
interface SecretState {
    readonly stored: boolean;
    readonly replacement: string | null;
}

const NOTHING_TO_KEEP = (): void => undefined;

/**
 * The kit's view of a setting's secret: a stored one masked; a replacement as typed, over a stored secret when there
 * is one to keep; anything else as an empty input with nothing stored.
 */
function secretState(value: SettingValue, keepable: boolean): SecretState {
    if (typeof value === 'object' && 'replace' in value) {
        return { stored: keepable, replacement: value.replace };
    }
    return { stored: typeof value === 'object' && 'set' in value && value.set, replacement: null };
}

export function SecretInput({
    id,
    value,
    onReplace,
    onKeep,
    onBlur,
    disabled,
    invalid,
    describedBy,
    width,
}: SecretInputProps): JSX.Element {
    const state = secretState(value, onKeep !== undefined);
    return (
        <KitSecretInput
            id={id}
            stored={state.stored}
            replacement={state.replacement}
            onReplace={onReplace}
            onKeep={onKeep ?? NOTHING_TO_KEEP}
            onBlur={onBlur}
            disabled={disabled}
            invalid={invalid}
            describedBy={describedBy}
            width={width}
        />
    );
}

/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
/**
 * What a wizard setting is: its key, kind, step, reach and format, and the values each kind holds.
 *
 * A value read from the store and a value typed into the wizard differ only for secrets: the store reports whether
 * a secret is set (never the secret itself), while an edit carries the replacement text.
 */
import type { Brand } from '@hryvinskyi/admin-ui';
import { type Result } from './result.ts';
import type { ScopeType } from './scope.ts';
import type { StepId } from './steps.ts';
export type SettingKey = Brand<string, 'SettingKey'>;
export declare const isSettingKey: (raw: string) => raw is SettingKey;
export declare function parseSettingKey(raw: string): SettingKey | null;
/** For keys the code itself spells; throws on a malformed one. */
export declare function requireSettingKey(raw: string): SettingKey;
export type SettingKind = 'flag' | 'choice' | 'text' | 'secret' | 'number';
export declare const isSettingKind: (raw: string) => raw is SettingKind;
/** A secret as the store reports it: whether one is saved. */
export interface SecretState {
    readonly set: boolean;
}
/** A secret as an edit carries it: the new plain text, sent once with the save and never read back. */
export interface SecretReplacement {
    readonly replace: string;
}
/** flag → boolean; choice, text and number → string; secret → whether it is set. */
export type StoredValue = boolean | string | SecretState;
/** flag → boolean; choice, text and number → string; secret → the replacement text. */
export type EditValue = boolean | string | SecretReplacement;
export type SettingValue = StoredValue | EditValue;
export interface SettingOption {
    readonly value: string;
    readonly label: string;
}
/** A format a text value must match, compiled once when the definition is built. */
export interface FormatPattern {
    readonly source: string;
    readonly flags: string;
    test(text: string): boolean;
}
/**
 * Compiles an ECMAScript pattern. The global and sticky flags are refused: they make `test()` remember where the
 * last match ended, so the same value would pass and fail on alternate calls.
 */
export declare function createFormatPattern(source: string, flags: string): Result<FormatPattern, 'invalid'>;
export interface SettingDefinition {
    readonly key: SettingKey;
    /** The stored configuration path. */
    readonly path: string;
    readonly kind: SettingKind;
    readonly step: StepId;
    /** Translated by the server. */
    readonly label: string;
    readonly options: readonly SettingOption[];
    /** The narrowest scope the setting can be set at. */
    readonly reach: ScopeType;
    readonly pattern?: FormatPattern;
    readonly min?: number;
    readonly max?: number;
    /** The store upper-cases the value before checking and saving it, so the wizard compares it upper-cased too. */
    readonly caseInsensitive: boolean;
}
/** A setting key that is not in the state reached a query: a programming error, not a person's mistake. */
export declare class UnknownSettingError extends Error {
    readonly key: string;
    constructor(key: string);
}
export declare const acceptsEdit: (kind: SettingKind, value: EditValue) => boolean;
/**
 * Whether two values say the same thing. A replacement secret is never the same as anything: the stored secret
 * is unknown to the browser, so typing one is always a change.
 */
export declare function sameValue(a: SettingValue, b: SettingValue): boolean;
/** No value to use: blank text, an unset secret, blank replacement text. A flag is never empty. */
export declare function isEmptyValue(value: SettingValue | undefined): boolean;
/** The text of a choice, text or number value; empty for anything else. */
export declare const textOf: (value: SettingValue | undefined) => string;
/** A flag's value; anything that is not `true` reads as off. */
export declare const flagOf: (value: SettingValue | undefined) => boolean;
/** What a save request carries for an edit: the value itself, or a secret's plain replacement text. */
export declare const wireValueOf: (value: EditValue) => boolean | string;

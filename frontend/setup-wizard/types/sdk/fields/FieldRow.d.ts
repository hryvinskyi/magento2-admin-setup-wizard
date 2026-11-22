/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
/**
 * One field as every step shows it, drawn by the admin UI kit's field row: the label with the narrowest scope the
 * setting can be set at, the help line, the control, an inline problem, and the origin line — where the value comes
 * from here, with the one action that changes it ("Override here" on an inherited value, "Use inherited value" on an
 * own one).
 *
 * `FieldRow` words a setting's reach and origin for the kit's row; `SettingField` binds it to a setting from
 * `useSetting()`: label, scope tag, origin, actions and the problem message come from the binding, and the control
 * gets the id, disabled state, problem flag, description ids and the blur handler that marks the field touched. A
 * problem reads the setting's own message when a plug-in sent one, else the frame's message for the problem's code.
 */
import type { ComponentChildren, JSX } from 'preact';
import type { FieldOrigin } from '../../domain/origin.ts';
import type { ScopeType } from '../../domain/scope.ts';
import type { SettingBinding } from '../hooks/use-setting.ts';
export interface FieldRowProps {
    /** The id of the control the label names. */
    readonly controlId: string;
    /** Translated (a setting's label comes translated from the server). */
    readonly label: string;
    /** The narrowest scope the setting can be set at, shown as a tag next to the label. */
    readonly reach: ScopeType;
    readonly origin: FieldOrigin;
    readonly onOverride: () => void;
    readonly onInherit: () => void;
    /** Translated. */
    readonly help?: string | undefined;
    /** The problem to show, translated; null or left out shows none. */
    readonly error?: string | null | undefined;
    /**
     * Whether the label is a `<label for>` (inputs, selects, switches). A control that names itself — a radio group
     * with its own label — gets a plain caption instead.
     */
    readonly labelFor?: boolean | undefined;
    readonly children: ComponentChildren;
}
export declare function FieldRow({ controlId, label, reach, origin, onOverride, onInherit, help, error, labelFor, children, }: FieldRowProps): JSX.Element;
/** What `SettingField` hands its control. */
export interface FieldControl {
    readonly id: string;
    /** Locked, out of reach, or inherited until overridden. */
    readonly disabled: boolean;
    /** A problem is shown. */
    readonly invalid: boolean;
    readonly describedBy: string | undefined;
    /** Marks the field touched, so its problems show. */
    readonly onBlur: () => void;
}
export interface SettingFieldProps {
    readonly setting: SettingBinding;
    /** Translated. */
    readonly help?: string | undefined;
    /** Replaces the setting's own label (translated). */
    readonly label?: string | undefined;
    readonly labelFor?: boolean | undefined;
    readonly children: (control: FieldControl) => ComponentChildren;
}
/** The id a setting's control gets, so labels, tests and links can name it. */
export declare const settingControlId: (key: string) => string;
export declare function SettingField({ setting, help, label, labelFor, children }: SettingFieldProps): JSX.Element;

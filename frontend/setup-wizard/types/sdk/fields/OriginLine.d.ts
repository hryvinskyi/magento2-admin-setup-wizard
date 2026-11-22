/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
/**
 * Where a value comes from at the scope being edited, in the two forms the wizard shows it, each drawn by the admin UI
 * kit's part of the same name:
 *
 * - the origin line: a chip ("Set for this store view", "Inherited from Default", the lock message) with the one
 *   action that changes it — "Override here" on an inherited value, "Use inherited value" on an own one. A field
 *   shows it under its control; a card or table shows it in its head, beside the title.
 * - the origin notice: the line that sits where a disabled part starts and says why it cannot be changed —
 *   inherited (with "Override here"), fixed by the deployment configuration, or set at a wider scope. It shows
 *   nothing while the value can be changed here.
 *
 * Which origin a value has is the domain's (`settingOrigin`); this file only words it, in the frame's phrases and the
 * scope tree's names.
 */
import type { JSX } from 'preact';
import type { FieldOrigin } from '../../domain/origin.ts';
export interface OriginLineProps {
    readonly origin: FieldOrigin;
    /** Offered on an inherited value; left out, the line offers no action there. */
    readonly onOverride?: (() => void) | undefined;
    /** Offered on the scope's own value; left out, the line offers no action there. */
    readonly onInherit?: (() => void) | undefined;
}
export declare function OriginLine({ origin, onOverride, onInherit }: OriginLineProps): JSX.Element;
export interface OriginNoticeProps {
    readonly origin: FieldOrigin;
    /** Makes an inherited value the scope's own; the notice offers it as "Override here". */
    readonly onOverride: () => void;
    /**
     * Phrase key of the sentence explaining an inherited value, with %1 the scope it comes from (or the built-in
     * default) and %2 the scope being edited — so a step can say what overriding lets the person do.
     */
    readonly inheritedPhrase?: string | undefined;
}
export declare function OriginNotice({ origin, onOverride, inheritedPhrase, }: OriginNoticeProps): JSX.Element | null;

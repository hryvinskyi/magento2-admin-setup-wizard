/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
/**
 * The bar pinned to the bottom of the wizard: Back, what is still unsaved (a live region, so a person hears the
 * count change and the save result), and the step's primary action. All texts arrive translated.
 */
import type { JSX } from 'preact';
export interface FooterProps {
    readonly back: {
        readonly label: string;
        readonly onClick: () => void;
        readonly disabled: boolean;
    };
    readonly status: {
        /** "2 unsaved changes", "All changes saved" … */
        readonly text: string;
        /** A note after the text ("saved with Save all in the last step"). */
        readonly note?: string | undefined;
        /** Whether something would be lost by leaving: drawn as an edit glyph in the accent colour. */
        readonly dirty: boolean;
    };
    readonly primary: {
        readonly label: string;
        readonly icon: string;
        readonly onClick: () => void;
        readonly disabled: boolean;
        /** In progress: does nothing when pressed, marked busy, keeps focus. */
        readonly busy: boolean;
    };
}
export declare function Footer({ back, status, primary }: FooterProps): JSX.Element;

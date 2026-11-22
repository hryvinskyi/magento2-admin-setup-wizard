/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
/**
 * The steps, in order, as a navigation landmark: wide, a vertical list under a progress bar, each step with its
 * marker, title, status in words and summary line; narrow, a wrapping row of chips above the content. Every step
 * can be visited; the current one is marked `aria-current="step"`. A status is always said in words (visibly in
 * the wide list, to assistive technology in the chips) and drawn with its own marker glyph, never by colour alone.
 * While a save is in flight no step can be visited.
 */
import type { JSX } from 'preact';
export interface StepperProps {
    /** Chips above the content instead of the side list. */
    readonly narrow: boolean;
}
export declare function Stepper({ narrow }: StepperProps): JSX.Element;

/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
/**
 * The order of the wizard's steps, and of anything else placed the same way (the review's sections). Parts without
 * an anchor keep the order they were registered in; a part that names an anchor comes right after it, after any part
 * placed there before it, and before whatever followed the anchor. A part whose anchor never appears (the module that
 * owns the anchor failed to load, or the anchors form a loop) cannot be placed and is reported instead of guessed at.
 */
import type { StepId } from '../domain/steps.ts';
export interface Placeable<K extends string = StepId> {
    readonly id: K;
    readonly after?: K;
}
export interface StepOrder<T extends Placeable<string>> {
    readonly placed: readonly T[];
    readonly unplaced: readonly T[];
}
export declare function orderSteps<T extends Placeable<string>>(steps: readonly T[]): StepOrder<T>;

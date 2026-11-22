/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
/** Subscribes to changes; returns the unsubscribe. */
export type Subscribe = (listener: () => void) => () => void;
/** @param sources must keep its identity between renders (a memo, a constant), or it is subscribed again each time */
export declare function useChangeCount(sources: readonly Subscribe[]): number;

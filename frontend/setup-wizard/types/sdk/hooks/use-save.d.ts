/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import { type RowOutcome } from '../../application/save-all.ts';
import { type SaveStatus } from '../../application/wizard-store.ts';
import { type StepBlocker } from './use-save-blockers.ts';
export interface SaveBinding {
    readonly status: SaveStatus;
    /** What holds the save back now; while any remain, `save()` sends nothing. */
    readonly blockers: readonly StepBlocker[];
    /** The outcome of the last save for one review row (by its id); null when that save did not reach the row. */
    outcomeOf(rowId: string): RowOutcome | null;
    save(): void;
}
export declare function useSave(): SaveBinding;

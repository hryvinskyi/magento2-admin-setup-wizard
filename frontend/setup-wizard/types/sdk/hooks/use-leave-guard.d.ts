/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
/** The phrase key of the question asked before leaving with unsaved changes. */
export declare const LEAVE_PHRASE = "frame.leave.confirm";
export interface LeaveGuard {
    /** True when there is nothing to lose or the person agreed to lose it. */
    confirmLeave(): boolean;
    /** Goes to `url` once `confirmLeave()` agrees. */
    leave(url: string): void;
}
export declare function useLeaveGuard(dirty: boolean): LeaveGuard;

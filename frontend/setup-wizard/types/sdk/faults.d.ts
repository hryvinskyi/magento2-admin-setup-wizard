/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
/**
 * Asking a part a step plug-in contributed — a step, a draft item, a slot of the frame — a question it may fail to
 * answer. A call that throws is reported to the log once per subject (the part and the question) and answers the safe
 * value the caller names, so one broken part never takes the stepper, the footer, the review or the other steps down.
 * A part that answers something the frame cannot use is reported the same way, once per subject.
 */
import type { Logger } from '../application/ports.ts';
export interface FaultLog {
    /** `call()`, or `fallback` when it throws; the first throw of each subject is logged. */
    guarded<T>(subject: string, fallback: T, call: () => T): T;
    /** Logs `message` with its detail, unless the same message was reported before. */
    report(message: string, detail?: unknown): void;
}
export declare function createFaultLog(logger: Logger): FaultLog;

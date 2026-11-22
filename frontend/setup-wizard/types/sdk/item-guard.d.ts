/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
/**
 * A plug-in's fault is never the page's: every question the frame asks a draft item about its state goes through
 * this guard, which the registry puts around each item as it is registered. The draft, the store, the hooks, the
 * footer's count, the review and saving everything therefore only ever hold the guarded item.
 *
 * A call that throws is logged once per item and question and answers the safe value:
 *
 * - whether it is pending: no — an item that cannot say is not sent;
 * - its review rows: none (rows that repeat a key count as a throw) — it then has nothing the frame can show or save;
 * - its issues: none — the server checks every value again;
 * - discarding all of it, or one row: the state as it was.
 *
 * Reading the slice is not guarded: it already succeeded when the plug-in registered, or the plug-in was left out.
 * Saving is not guarded here either: saving everything treats an item whose call throws as a failed call. When the
 * item is sent passes through as the item says, `normal` when it says nothing. The item's
 * own step, which reads the item through its own handle, is contained by the shell's step boundary.
 */
import type { SavableItem } from '../application/draft-item-definition.ts';
import type { FaultLog } from './faults.ts';
/** The item behind the guard; its id, its slice reader and its saving pass through. */
export declare function guardItem(item: SavableItem, faults: FaultLog): SavableItem;

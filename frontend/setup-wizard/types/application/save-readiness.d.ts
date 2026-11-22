/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import { type Draft, type DraftItemEntry } from '../domain/draft.ts';
import type { DraftItemId, ItemIssue } from '../domain/draft-item.ts';
import type { ScopeId } from '../domain/scope.ts';
import type { StepId } from '../domain/steps.ts';
import type { SettingIssue } from '../domain/validation.ts';
import { type SettingsView } from '../domain/view.ts';
/** One step's check: what holds it back in a view. */
export interface StepCheck {
    readonly id: StepId;
    issuesAt(view: SettingsView): readonly SettingIssue[];
}
/** A step that has issues at a scope Save all would write. */
export interface SaveBlocker {
    readonly step: StepId;
    readonly scope: ScopeId;
    readonly issues: readonly SettingIssue[];
}
/** Every step with issues at a scope with pending changes: by scope (tree order), then in step order. */
export declare function saveBlockers(draft: Draft, steps: readonly StepCheck[]): readonly SaveBlocker[];
/** A pending draft item that reports issues on a step. */
export interface ItemBlocker {
    readonly item: DraftItemId;
    readonly step: StepId;
    readonly issues: readonly ItemIssue[];
}
/**
 * Every pending item's issues, one blocker per item and step: items in registration order, each item's steps in the
 * order its issues first name them. `issuesOf` asks an item for its issues (the caller keeps a broken item from
 * breaking the rest).
 */
export declare function itemBlockers(draft: Draft, issuesOf: (entry: DraftItemEntry) => readonly ItemIssue[]): readonly ItemBlocker[];

/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * Whether Save all may send the draft. A step with issues holds its own Continue back; Save all is held back the
 * same way, at every scope it would write: while any step has issues at a scope with pending changes, nothing is
 * sent, and each such step is named with that scope so the person can go and fix it.
 *
 * A scope without pending setting changes is not checked: saving does not touch it, so its problems are not this
 * save's. A draft item is not a scope's: its issues hold Save all back only while the item has pending changes, for
 * the same reason — an untouched item is not sent.
 */
import { changes } from '../domain/diff.ts';
import { pendingItems, type Draft, type DraftItemEntry } from '../domain/draft.ts';
import type { DraftItemId, ItemIssue } from '../domain/draft-item.ts';
import type { ScopeId } from '../domain/scope.ts';
import type { StepId } from '../domain/steps.ts';
import type { SettingIssue } from '../domain/validation.ts';
import { viewOf, type SettingsView } from '../domain/view.ts';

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

/** The scopes with pending changes, in tree order. */
function changedScopes(draft: Draft): readonly ScopeId[] {
    return [...new Set(changes(draft).map((change) => change.scope))];
}

/** Every step with issues at a scope with pending changes: by scope (tree order), then in step order. */
export function saveBlockers(draft: Draft, steps: readonly StepCheck[]): readonly SaveBlocker[] {
    return changedScopes(draft).flatMap((scope) => {
        const view = viewOf(draft, scope);
        return steps
            .map((step): SaveBlocker => ({ step: step.id, scope, issues: step.issuesAt(view) }))
            .filter((blocker) => blocker.issues.length > 0);
    });
}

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
export function itemBlockers(
    draft: Draft,
    issuesOf: (entry: DraftItemEntry) => readonly ItemIssue[],
): readonly ItemBlocker[] {
    return pendingItems(draft).flatMap((entry) => {
        const byStep = new Map<StepId, ItemIssue[]>();
        for (const issue of issuesOf(entry)) {
            byStep.set(issue.step, [...(byStep.get(issue.step) ?? []), issue]);
        }
        return [...byStep].map(([step, issues]): ItemBlocker => ({ item: entry.item.id, step, issues }));
    });
}

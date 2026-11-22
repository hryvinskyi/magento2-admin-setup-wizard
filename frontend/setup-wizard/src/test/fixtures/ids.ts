/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The fixtures' states as the domain sees them, and short ways to spell ids in tests.
 */
import { parseState, type WireState } from '../../adapters/contract.ts';
import { requireDraftItemId, type DraftItemId } from '../../domain/draft-item.ts';
import { requireScopeId, type ScopeId } from '../../domain/scope.ts';
import { requireSettingKey, type SettingKey } from '../../domain/setting.ts';
import type { WizardSnapshot } from '../../domain/snapshot.ts';
import { requireStepId, type StepId } from '../../domain/steps.ts';

export const snapshotOf = (state: WireState): WizardSnapshot => parseState(state);

export const scope = (raw: string): ScopeId => requireScopeId(raw);
export const key = (raw: string): SettingKey => requireSettingKey(raw);
export const step = (raw: string): StepId => requireStepId(raw);
export const itemId = (raw: string): DraftItemId => requireDraftItemId(raw);

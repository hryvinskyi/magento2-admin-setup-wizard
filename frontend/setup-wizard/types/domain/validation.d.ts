/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
/**
 * Feedback rules for settings. They mirror the store's checks with the store's own parameters (each format pattern
 * and range comes from the server) and add the "required" rules the step plug-ins register; the store checks again
 * on save and stays the authority. Every rule answers a code, never wording.
 *
 * Required rules live in a registry instance the composition root creates and hands to each step plug-in, so every
 * part of the page registers into, and reads from, the same one. The frame registers none of its own.
 */
import { type SettingDefinition, type SettingKey, type SettingValue } from './setting.ts';
import type { StepId } from './steps.ts';
import type { SettingsView } from './view.ts';
export type IssueCode = 'required' | 'format' | 'range';
export interface SettingIssue {
    readonly key: SettingKey;
    readonly code: IssueCode;
}
/** The text the store would check: trimmed, upper-cased for a case-insensitive setting. */
export declare function normalisedText(definition: SettingDefinition, text: string): string;
export declare function checkFormat(definition: SettingDefinition, value: SettingValue): 'format' | null;
/** Outside the definition's minimum or maximum. Only a well-formed number is compared. */
export declare function checkRange(definition: SettingDefinition, value: SettingValue): 'range' | null;
/** Whether the setting needs a value in this view. */
export type RequirementRule = (view: SettingsView) => boolean;
export interface RequirementRegistry {
    register(key: SettingKey, rule: RequirementRule): void;
    /** Required when any rule registered for the key says so. */
    isRequired(key: SettingKey, view: SettingsView): boolean;
    /** `required` when the setting is required here and has no value. */
    issuesFor(key: SettingKey, view: SettingsView): readonly IssueCode[];
}
export declare function createRequirementRegistry(): RequirementRegistry;
/** Every issue of one setting in the view: required first, then format, then range. */
export declare function settingIssues(key: SettingKey, view: SettingsView, registry: RequirementRegistry): readonly IssueCode[];
/**
 * The issues that block continuing past a step. Only settings a person can change here count: a store view is
 * not held back by a website-only setting, a locked one, or a value it inherits and did not set.
 */
export declare function stepIssues(step: StepId, view: SettingsView, registry: RequirementRegistry): readonly SettingIssue[];

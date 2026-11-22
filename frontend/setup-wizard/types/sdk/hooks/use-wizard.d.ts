/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import { type WizardAction, type WizardState } from '../../application/wizard-store.ts';
import { type Change } from '../../domain/diff.ts';
import { type SettingsView } from '../../domain/view.ts';
export interface WizardBinding {
    readonly state: WizardState;
    readonly dispatch: (action: WizardAction) => void;
    /** The draft at the current scope. */
    readonly view: SettingsView;
    /** Every pending setting change, across all scopes. */
    readonly pending: readonly Change[];
    /** Whether anything would be lost by leaving: a setting change, or an item with a pending change. */
    readonly dirty: boolean;
}
export declare function useWizard(): WizardBinding;
/**
 * Whether the wizard holds still for a save in flight: edits, the scope and the step cannot change until it settles,
 * so controls that change them are shown unavailable.
 */
export declare function useEditLock(): boolean;

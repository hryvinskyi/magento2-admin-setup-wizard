/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
/**
 * The scope being edited: a select over the scopes of the state (the default scope, each website, its store views
 * indented under it) and a line saying what the scope's values apply to. Changing it keeps every edit and forgets
 * which fields were touched, as each scope shows its own problems. While a save is in flight the scope cannot
 * change.
 *
 * The bar follows the wizard's reach: a wizard whose state holds one scope (the default scope alone) has nothing to
 * choose, so the bar renders nothing and takes no space.
 */
import type { JSX } from 'preact';
export interface ScopeBarProps {
    readonly id?: string | undefined;
}
export declare function ScopeBar({ id }: ScopeBarProps): JSX.Element | null;

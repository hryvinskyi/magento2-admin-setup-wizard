/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The stored snapshot the server sends: the scopes the wizard offers, each setting with its built-in default, the
 * values stored per scope and the scopes where deployment configuration locks it, and each draft item's slice.
 *
 * Stored values and locks only name scopes of the tree, and only scopes within the setting's reach. A wizard that
 * offers the default scope alone has a tree of that one scope.
 */
import type { DraftItemId } from './draft-item.ts';
import type { OwnValues } from './inheritance.ts';
import type { JsonObject } from '@hryvinskyi/admin-ui';
import type { ScopeId, ScopeTree } from './scope.ts';
import type { SettingDefinition, SettingKey, StoredValue } from './setting.ts';

export interface SettingState {
    readonly definition: SettingDefinition;
    readonly builtIn: StoredValue;
    readonly stored: OwnValues<StoredValue>;
    /** Scope → the server's explanation of why the value cannot be changed there. */
    readonly locks: ReadonlyMap<ScopeId, string>;
}

export interface WizardSnapshot {
    readonly tree: ScopeTree;
    /** In the order the server listed the definitions. */
    readonly settings: ReadonlyMap<SettingKey, SettingState>;
    /** Item id → its slice, read only by the item registered under that id. */
    readonly items: ReadonlyMap<DraftItemId, JsonObject>;
}

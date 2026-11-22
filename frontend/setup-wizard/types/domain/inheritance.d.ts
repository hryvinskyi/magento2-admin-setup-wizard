/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
/**
 * How a value reaches a scope. A scope uses its own value when it has one, else the nearest ancestor's (store view
 * → website → default), else the built-in default. The server re-derives all of this on save; the browser computes
 * it only to show what a person's edits will do.
 */
import type { Scope, ScopeId, ScopeTree, ScopeType } from './scope.ts';
/** The values set at each scope (a scope without an entry inherits). */
export type OwnValues<V> = ReadonlyMap<ScopeId, V>;
export declare const BUILT_IN = "builtIn";
/** Where an effective value comes from: a scope's own value, or the built-in default. */
export type ValueSource = ScopeId | typeof BUILT_IN;
/** The scope whose value applies at `scope`, the scope itself included. */
export declare function sourceOf<V>(tree: ScopeTree, own: OwnValues<V>, scope: ScopeId): ValueSource;
/** Where `scope` would take its value from without a value of its own: the nearest ancestor's, or the built-in. */
export declare function inheritedFrom<V>(tree: ScopeTree, own: OwnValues<V>, scope: ScopeId): ValueSource;
/** The value that applies at `scope`. */
export declare function effectiveValue<V>(tree: ScopeTree, own: OwnValues<V>, builtIn: V, scope: ScopeId): V;
/** Scopes below the default scope that set their own value, in tree order. */
export declare function overriders<V>(tree: ScopeTree, own: OwnValues<V>): readonly ScopeId[];
/**
 * Whether a setting can be set at a scope at all: a website-only setting is not set per store view, a
 * default-only one only at the default scope.
 */
export declare function isEditableAt(definition: {
    readonly reach: ScopeType;
}, scope: Scope): boolean;

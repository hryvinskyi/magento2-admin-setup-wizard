/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
/**
 * Configuration scopes: the default scope, websites and store views, and the tree they form. A store view inherits
 * from its website, a website from the default scope.
 */
import type { Brand } from '@hryvinskyi/admin-ui';
import { type Result } from './result.ts';
export type ScopeId = Brand<string, 'ScopeId'>;
export type ScopeType = 'default' | 'website' | 'store';
export declare const isScopeType: (raw: string) => raw is ScopeType;
export declare const isScopeId: (raw: string) => raw is ScopeId;
/** `default`, `website:<id>` or `store:<id>`; anything else is not a scope id. */
export declare function parseScopeId(raw: string): ScopeId | null;
/** For ids the code itself spells; throws on a malformed one. */
export declare function requireScopeId(raw: string): ScopeId;
export declare const DEFAULT_SCOPE: ScopeId;
/** The type a scope id spells: its prefix. */
export declare function scopeTypeOf(id: ScopeId): ScopeType;
export interface Scope {
    readonly id: ScopeId;
    readonly type: ScopeType;
    readonly name: string;
    readonly code: string;
    readonly domain?: string;
    readonly parent: ScopeId | null;
}
/** A scope id the tree does not hold reached a query: a programming error, not a person's mistake. */
export declare class UnknownScopeError extends Error {
    readonly scope: string;
    constructor(scope: string);
}
export interface ScopeTree {
    /** Every scope, in the order the server sorted them (default, then each website followed by its store views). */
    readonly scopes: readonly Scope[];
    has(id: ScopeId): boolean;
    /** @throws UnknownScopeError */
    get(id: ScopeId): Scope;
    /** Position in `scopes`, for ordering lists by scope. @throws UnknownScopeError */
    indexOf(id: ScopeId): number;
    /** @throws UnknownScopeError */
    parentOf(id: ScopeId): ScopeId | null;
    /** Direct children, in tree order. @throws UnknownScopeError */
    childrenOf(id: ScopeId): readonly ScopeId[];
    /** The scope itself, then each ancestor up to and including the default scope. @throws UnknownScopeError */
    chain(id: ScopeId): readonly ScopeId[];
    /** The website a store view belongs to; a website is its own; the default scope has none. @throws UnknownScopeError */
    websiteOf(id: ScopeId): ScopeId | null;
}
export type ScopeTreeRefusalCode = 'duplicate' | 'type_mismatch' | 'no_default' | 'dangling_parent' | 'cycle' | 'parent_type';
export interface ScopeTreeRefusal {
    readonly code: ScopeTreeRefusalCode;
    readonly scope: ScopeId;
}
/**
 * Builds the tree, refusing a scope listed twice, an id whose prefix contradicts its type, a missing default
 * scope, a parent that is not in the list, a cycle, or a parent of the wrong type.
 */
export declare function createScopeTree(scopes: readonly Scope[]): Result<ScopeTree, ScopeTreeRefusal>;

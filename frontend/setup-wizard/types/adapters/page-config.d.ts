/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
/**
 * The page configuration a wizard's template prints as JSON inside the wizard's root: which wizard it is, the session
 * values, the wording, the step plug-ins to load, the scope to open at, the stored state and the data each plug-in
 * alone reads. It arrives as `unknown`; a field of the wrong shape stops the parse with a `ContractError` naming the
 * first wrong path, so a half-read configuration never starts a wizard.
 *
 * The session values (`formKey`, `endpoints`, `links`) are the document the session endpoint answers, and the state
 * is the one a settings save answers: both are read by the parsers of those answers, at their paths in this document.
 */
import type { Session } from '../application/session.ts';
import type { JsonValue } from '@hryvinskyi/admin-ui';
import { type ScopeId, type ScopeType } from '../domain/scope.ts';
import type { WizardSnapshot } from '../domain/snapshot.ts';
import { type WireSession, type WireState } from './contract.ts';
/** The page configuration as the server prints it. */
export interface WirePageConfig extends WireSession {
    readonly wizard: {
        readonly id: string;
        readonly title: string;
        readonly breadcrumbs?: readonly string[];
        readonly icon: string;
        readonly reach: ScopeType;
    };
    readonly locale: string;
    readonly phrases: Readonly<Record<string, string>>;
    readonly plugins: readonly {
        readonly id: string;
        readonly module: string;
    }[];
    readonly initialScope: string;
    readonly state: WireState;
    readonly extensions: Readonly<Record<string, unknown>>;
}
/** Which wizard the page shows. */
export interface WizardIdentity {
    readonly id: string;
    /** Translated by the server. */
    readonly title: string;
    /**
     * The trail of the admin menu that leads to the wizard, outermost first, translated by the server; empty when the
     * wizard declares none or the document carries none.
     */
    readonly breadcrumbs: readonly string[];
    /** The name of the glyph the page's header draws; empty for none. */
    readonly icon: string;
    /** The narrowest scope the wizard offers: every scope of its tree lies within it. */
    readonly reach: ScopeType;
}
/** A step plug-in the page loads. */
export interface PluginReference {
    readonly id: string;
    /** The bare specifier the page's import map resolves. */
    readonly module: string;
}
export interface PageConfig {
    readonly wizard: WizardIdentity;
    /** The session values the page was printed with; the page renews them later, so nothing keeps these. */
    readonly session: Session;
    /** The admin user's interface locale, for plural rules and number formats. */
    readonly locale: string;
    /** Phrase key → text already translated by the server. */
    readonly phrases: ReadonlyMap<string, string>;
    /** In the order the page loads and registers them. */
    readonly plugins: readonly PluginReference[];
    readonly initialScope: ScopeId;
    readonly state: WizardSnapshot;
    /** Plug-in id → data only that plug-in reads; the plug-in parses it. */
    readonly extensions: ReadonlyMap<string, JsonValue>;
}
/** The page configuration the wizard's template prints. */
export declare function parsePageConfig(value: unknown): PageConfig;

/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
/**
 * Everything one wizard page shares: the parsed page configuration, the ports, the wording and the registries the
 * shell and the step plug-ins fill. Each page builds exactly one; nothing here is module-level state, so a test
 * builds as many as it likes.
 *
 * A plug-in registers through the `WizardSdk` it is handed: steps, required-value rules, draft items, and what goes
 * into the places of the frame's own parts it may fill (the closing step's sections, the primary button's label, the
 * saved panel, the header's badges). Its registrations are collected first and applied only when its `register()`
 * returned and every one of them can be applied, so a plug-in that fails half-way contributes nothing rather than
 * half a step. Once registration is over every registered draft item has a slice it can read,
 * so starting the draft cannot fail for a plug-in's sake.
 */
import type { SavableItem } from '../application/draft-item-definition.ts';
import type { ItemEndpoints, ItemTransports, Logger, Navigator, SettingsGateway } from '../application/ports.ts';
import { type SessionSource } from '../application/session.ts';
import { type Fetch, type JsonClient } from '@hryvinskyi/admin-ui';
import type { PageConfig } from '../adapters/page-config.ts';
import type { DraftItemId } from '../domain/draft-item.ts';
import type { SettingKey } from '../domain/setting.ts';
import { type RequirementRegistry, type RequirementRule } from '../domain/validation.ts';
import { type FaultLog } from './faults.ts';
import { type Translator } from './i18n/translator.ts';
import { type DraftItemRegistry } from './items.ts';
import { type HeaderBadge, type ReviewSection, type SaveLabel, type SavedPanelContribution, type SlotRegistry } from './slots.ts';
import { type ClosingStep, type StepContribution, type StepRegistry } from './steps.ts';
/** What a step plug-in's `register()` receives. */
export interface WizardSdk {
    /** @throws StepTakenError (when applied) */
    registerStep(step: StepContribution): void;
    registerRequirement(key: SettingKey, rule: RequirementRule): void;
    /**
     * An item made with `defineDraftItem()`. The plug-in keeps the handle and reads the item through the hooks.
     *
     * @throws DraftItemTakenError, MissingItemSliceError, or the item's reader's error (when applied)
     */
    registerDraftItem(item: SavableItem): void;
    /**
     * A section of the closing step under the table of changes, in registration order or after the section it names;
     * drawn whether or not anything is pending, never once everything is saved. One that fails to render shows the
     * frame's failure line in its place.
     *
     * @throws SlotTakenError when the id is taken (when applied)
     */
    registerReviewSection(section: ReviewSection): void;
    /**
     * The primary button's label on the closing step. One per wizard; one that throws leaves the frame's label.
     *
     * @throws SlotTakenError when another registration gave one (when applied)
     */
    registerSaveLabel(label: SaveLabel): void;
    /**
     * What the panel shown once everything is saved adds: a title and a line in place of the frame's, facts after the
     * frame's own, lists of ways on. A part that throws is left out.
     *
     * @throws SlotTakenError when another registration gave a title, or a line (when applied)
     */
    registerSavedPanel(panel: SavedPanelContribution): void;
    /** A badge in the frame's header, before the ways out, in registration order; one that throws is left out. */
    registerHeaderBadge(badge: HeaderBadge): void;
    /**
     * The data the server sent for one plug-in, unparsed. A plug-in parses it while it registers, so data of the wrong
     * shape keeps the plug-in out of the page instead of breaking its step later.
     */
    extensionData(pluginId: string): unknown;
    /** The page's wording: an item words its review rows and its issues through it. */
    readonly translator: Translator;
}
/** A step plug-in module's default export. */
export type PluginRegister = (sdk: WizardSdk) => void;
export interface WizardRuntime {
    readonly config: PageConfig;
    /** The form key, endpoints and links valid now; renewed after the person signs in again. */
    readonly session: SessionSource;
    /** The JSON client with the wizard's request rules, signing each request with the current form key. */
    readonly client: JsonClient;
    readonly settings: SettingsGateway;
    /** Each item's save endpoint. */
    readonly itemTransports: ItemTransports;
    /** Each item's other endpoints, for its step's own calls. */
    readonly itemEndpoints: (item: DraftItemId) => ItemEndpoints;
    readonly navigator: Navigator;
    readonly logger: Logger;
    readonly translator: Translator;
    readonly steps: StepRegistry;
    readonly requirements: RequirementRegistry;
    readonly items: DraftItemRegistry;
    /** What the plug-ins put into the places of the frame's own parts. */
    readonly slots: SlotRegistry;
    /** Logs each fault of a contributed part once for the page. */
    readonly faults: FaultLog;
    /** Registers straight into this runtime's registries, one call at a time. */
    readonly sdk: WizardSdk;
}
export interface RuntimeDependencies {
    readonly fetch: Fetch;
    /** What relative endpoint addresses resolve against. */
    readonly baseUrl: string;
    readonly navigator: Navigator;
    readonly logger: Logger;
    /** The shell's closing steps, placed after every other step in this order. */
    readonly closing?: readonly ClosingStep[];
    /** Replaces the settings gateway over the client (tests). */
    readonly settings?: SettingsGateway;
    /** Replaces the items' save transports over the client (tests). */
    readonly itemTransports?: ItemTransports;
    /** Called for a phrase key the page configuration lacks; by default the logger reports it. */
    readonly onMissingPhrase?: (key: string) => void;
}
/** @throws StepTakenError when two closing steps share an id */
export declare function createWizardRuntime(config: PageConfig, dependencies: RuntimeDependencies): WizardRuntime;
/**
 * Runs a plug-in's `register()` and applies what it registered, all or nothing: nothing is applied when `register()`
 * throws, when a step id is taken (by another plug-in, by the shell's closing steps, or twice by itself), when a draft
 * item id is taken, when an item has no slice or cannot read it, or when a slot it asks for is taken (a review
 * section's id, or a place that holds one answer: the primary button's label, the saved panel's title or line).
 *
 * @throws whatever `register()` throws, StepTakenError, DraftItemTakenError, MissingItemSliceError, an item reader's
 *     error, SlotTakenError
 */
export declare function applyPlugin(runtime: WizardRuntime, register: PluginRegister): void;

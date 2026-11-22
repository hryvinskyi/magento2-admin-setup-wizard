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
import type {
    ItemEndpoints,
    ItemTransports,
    Logger,
    Navigator,
    SettingsGateway,
} from '../application/ports.ts';
import { createSessionSource, type Session, type SessionSource } from '../application/session.ts';
import { at } from '@hryvinskyi/admin-ui';
import {
    createItemEndpoints,
    createItemTransports,
    createSessionReader,
    createSettingsGateway,
} from '../adapters/http-gateway.ts';
import { createJsonClient, type Fetch, type JsonClient } from '@hryvinskyi/admin-ui';
import type { PageConfig } from '../adapters/page-config.ts';
import type { DraftItemId } from '../domain/draft-item.ts';
import type { SettingKey } from '../domain/setting.ts';
import type { StepId } from '../domain/steps.ts';
import { createRequirementRegistry, type RequirementRegistry, type RequirementRule } from '../domain/validation.ts';
import { createFaultLog, type FaultLog } from './faults.ts';
import { createTranslator, type Translator } from './i18n/translator.ts';
import {
    createDraftItemRegistry,
    DraftItemTakenError,
    MissingItemSliceError,
    type DraftItemRegistry,
} from './items.ts';
import {
    createSlotRegistry,
    NO_SLOT_CONTRIBUTIONS,
    type HeaderBadge,
    type ReviewSection,
    type SaveLabel,
    type SavedPanelContribution,
    type SlotRegistry,
} from './slots.ts';
import {
    createStepRegistry,
    StepTakenError,
    type ClosingStep,
    type StepContribution,
    type StepRegistry,
} from './steps.ts';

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
export function createWizardRuntime(config: PageConfig, dependencies: RuntimeDependencies): WizardRuntime {
    // The session is renewed through the client, and the client signs every request with the session's form key.
    const session = createSessionSource(
        config.session,
        (current: Session, signal: AbortSignal): Promise<Session> => readSession(current, signal),
    );
    const client = createJsonClient({
        formKey: () => session.current().formKey,
        baseUrl: dependencies.baseUrl,
        fetch: dependencies.fetch,
    });
    const readSession = createSessionReader(client);
    const endpoints = () => session.current().endpoints;
    const logger = dependencies.logger;
    const translator = createTranslator({
        locale: config.locale,
        phrases: config.phrases,
        onMissing: dependencies.onMissingPhrase ?? ((key: string): void => logger.error(`Missing phrase: ${key}`)),
    });
    const steps = createStepRegistry(dependencies.closing ?? []);
    const requirements = createRequirementRegistry();
    const faults = createFaultLog(logger);
    const items = createDraftItemRegistry(faults);
    const slots = createSlotRegistry();

    return Object.freeze({
        config,
        session,
        client,
        settings: dependencies.settings ?? createSettingsGateway(endpoints, client),
        itemTransports: dependencies.itemTransports ?? createItemTransports(endpoints, client),
        itemEndpoints: createItemEndpoints(endpoints, client),
        navigator: dependencies.navigator,
        logger,
        translator,
        steps,
        requirements,
        items,
        slots,
        faults,
        sdk: Object.freeze({
            registerStep: (step: StepContribution): void => steps.register(step),
            registerRequirement: (key: SettingKey, rule: RequirementRule): void => requirements.register(key, rule),
            registerDraftItem: (item: SavableItem): void => {
                checkItem(config, items, item);
                items.register(item);
            },
            registerReviewSection: (section: ReviewSection): void =>
                slots.add({ ...NO_SLOT_CONTRIBUTIONS, sections: [section] }),
            registerSaveLabel: (label: SaveLabel): void => slots.add({ ...NO_SLOT_CONTRIBUTIONS, saveLabels: [label] }),
            registerSavedPanel: (panel: SavedPanelContribution): void =>
                slots.add({ ...NO_SLOT_CONTRIBUTIONS, savedPanels: [panel] }),
            registerHeaderBadge: (badge: HeaderBadge): void =>
                slots.add({ ...NO_SLOT_CONTRIBUTIONS, headerBadges: [badge] }),
            extensionData: (pluginId: string): unknown => config.extensions.get(pluginId),
            translator,
        }),
    });
}

/**
 * Whether the page can hold the item: its id is free and the server sent a slice the item can read.
 *
 * @throws DraftItemTakenError, MissingItemSliceError, or the item's reader's error naming the path
 */
function checkItem(config: PageConfig, registered: DraftItemRegistry, item: SavableItem): void {
    if (registered.has(item.id)) {
        throw new DraftItemTakenError(item.id);
    }
    const slice = config.state.items.get(item.id);
    if (slice === undefined) {
        throw new MissingItemSliceError(item.id);
    }
    item.read(slice, at('$.state.items', item.id));
}

/**
 * Runs a plug-in's `register()` and applies what it registered, all or nothing: nothing is applied when `register()`
 * throws, when a step id is taken (by another plug-in, by the shell's closing steps, or twice by itself), when a draft
 * item id is taken, when an item has no slice or cannot read it, or when a slot it asks for is taken (a review
 * section's id, or a place that holds one answer: the primary button's label, the saved panel's title or line).
 *
 * @throws whatever `register()` throws, StepTakenError, DraftItemTakenError, MissingItemSliceError, an item reader's
 *     error, SlotTakenError
 */
export function applyPlugin(runtime: WizardRuntime, register: PluginRegister): void {
    const steps: StepContribution[] = [];
    const requirements: [SettingKey, RequirementRule][] = [];
    const items: SavableItem[] = [];
    const slots: {
        readonly sections: ReviewSection[];
        readonly saveLabels: SaveLabel[];
        readonly headerBadges: HeaderBadge[];
        readonly savedPanels: SavedPanelContribution[];
    } = { sections: [], saveLabels: [], headerBadges: [], savedPanels: [] };
    register(Object.freeze({
        registerStep: (step: StepContribution): void => void steps.push(step),
        registerRequirement: (key: SettingKey, rule: RequirementRule): void => void requirements.push([key, rule]),
        registerDraftItem: (item: SavableItem): void => void items.push(item),
        registerReviewSection: (section: ReviewSection): void => void slots.sections.push(section),
        registerSaveLabel: (label: SaveLabel): void => void slots.saveLabels.push(label),
        registerSavedPanel: (panel: SavedPanelContribution): void => void slots.savedPanels.push(panel),
        registerHeaderBadge: (badge: HeaderBadge): void => void slots.headerBadges.push(badge),
        extensionData: runtime.sdk.extensionData,
        translator: runtime.translator,
    }));

    const stepIds = new Set<StepId>();
    for (const step of steps) {
        if (stepIds.has(step.id) || runtime.steps.has(step.id)) {
            throw new StepTakenError(step.id);
        }
        stepIds.add(step.id);
    }
    const itemIds = new Set<DraftItemId>();
    for (const item of items) {
        if (itemIds.has(item.id)) {
            throw new DraftItemTakenError(item.id);
        }
        itemIds.add(item.id);
        checkItem(runtime.config, runtime.items, item);
    }
    runtime.slots.check(slots);

    steps.forEach((step) => runtime.steps.register(step));
    requirements.forEach(([key, rule]) => runtime.requirements.register(key, rule));
    items.forEach((item) => runtime.items.register(item));
    runtime.slots.add(slots);
}

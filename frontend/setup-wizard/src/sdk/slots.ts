/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The places in the frame's own parts — the closing step, the primary button, the saved panel, the header — that a
 * step plug-in may fill. The frame draws each of them and decides when; a plug-in only says what goes there, as a
 * function the frame calls with the draft as it stands (and, for the saved panel, with the save's report). Whatever
 * such a function throws, the frame draws its own part without it and logs the fault.
 *
 * Some places hold one answer for the whole wizard — the primary button's label, the saved panel's title and its
 * line — and a second plug-in asking for one of them fails its registration with `SlotTakenError`, as a second step
 * with a taken id does. The others gather every plug-in's contribution in registration order.
 */
import type { ComponentType } from 'preact';
import type { SaveReport } from '../application/save-all.ts';
import { orderSteps, type StepOrder } from '../application/step-order.ts';
import type { BadgeVariant } from '@hryvinskyi/admin-ui';
import type { StepSummaryContext } from './steps.ts';

/** One place that holds one answer for the whole wizard was asked for twice: the page could show only one. */
export class SlotTakenError extends Error {
    readonly slot: string;

    constructor(slot: string) {
        super(`The wizard's ${slot} is already taken by another registration`);
        this.name = 'SlotTakenError';
        this.slot = slot;
    }
}

/**
 * A part of the closing step a plug-in adds under the table of changes (a choice to make before saving, a warning
 * with a way to the step that fixes it). Shown whether or not anything is pending, never once everything is saved.
 */
export interface ReviewSection {
    /** Names the section among the review's sections; another section may follow it by this id. */
    readonly id: string;
    /** The section this one follows; left out, the section follows the ones registered before it. */
    readonly after?: string;
    /** Rendered inside a boundary of its own; reads everything through the SDK's hooks. */
    readonly component: ComponentType;
}

/**
 * The primary button's label on the closing step, read with the draft as it stands: translated text, or null for
 * the frame's own "Save all". While a save is in flight the button says the frame's "Saving…" whatever this says.
 */
export type SaveLabel = (context: StepSummaryContext) => string | null;

/** What a header badge shows: one of the kit badge's variants, and translated text. */
export interface HeaderBadgeView {
    readonly variant: BadgeVariant;
    readonly text: string;
}

/** A badge in the frame's header, before the ways out (a feature's state: on or off). */
export interface HeaderBadge {
    /** Read with the draft as it stands; null shows no badge. */
    readonly badge: (context: StepSummaryContext) => HeaderBadgeView | null;
    /**
     * For a badge that also reads state of its own: calls the listener whenever that state changes, so the header
     * reads the badge again. Returns the unsubscribe.
     */
    readonly subscribe?: (listener: () => void) => () => void;
}

/** What the saved panel's parts read: the draft after the save, at the current scope, and the save's report. */
export interface SavedPanelContext extends StepSummaryContext {
    readonly report: SaveReport;
}

/** One fact of the saved panel: a label and its value, both translated. */
export interface SavedFact {
    readonly label: string;
    readonly value: string;
}

/** One way on from the saved panel: a line saying what is there, and the link that opens it. */
export interface SavedLink {
    /** Translated. */
    readonly title: string;
    /** A line under the title, translated; left out, none. */
    readonly meta?: string;
    readonly href: string;
    /** The link's text, translated. */
    readonly action: string;
}

/**
 * A list of ways on. Without a heading it is drawn inside the saved panel, under its head; with one, as a card of
 * its own after the panel.
 */
export interface SavedLinks {
    /** Translated; left out, the list sits inside the saved panel. */
    readonly heading?: string;
    /** A line under the heading, translated. */
    readonly subtitle?: string;
    /** The glyph of the card's tile; left out, the frame's own. */
    readonly icon?: string;
    readonly items: readonly SavedLink[];
}

/**
 * What a plug-in adds to the panel shown once everything is saved. Every part is read with the draft after the save
 * and the save's report. The frame's title and line stay unless a plug-in gives its own (null keeps the frame's);
 * facts follow the frame's own two, links follow the panel's head; several plug-ins' facts and links are shown in
 * registration order.
 */
export interface SavedPanelContribution {
    readonly title?: (context: SavedPanelContext) => string | null;
    readonly text?: (context: SavedPanelContext) => string | null;
    readonly facts?: (context: SavedPanelContext) => readonly SavedFact[];
    readonly links?: (context: SavedPanelContext) => SavedLinks | null;
}

/** What one registration (one plug-in, or one direct call) asks of the slots. */
export interface SlotContributions {
    readonly sections: readonly ReviewSection[];
    readonly saveLabels: readonly SaveLabel[];
    readonly headerBadges: readonly HeaderBadge[];
    readonly savedPanels: readonly SavedPanelContribution[];
}

export const NO_SLOT_CONTRIBUTIONS: SlotContributions = Object.freeze({
    sections: [],
    saveLabels: [],
    headerBadges: [],
    savedPanels: [],
});

export interface SlotRegistry {
    /** @throws SlotTakenError when the contributions would take a place that holds one answer twice, or a section id */
    check(contributions: SlotContributions): void;
    /**
     * Adds every contribution, or none of them.
     *
     * @throws SlotTakenError as `check()` does
     */
    add(contributions: SlotContributions): void;
    /** The review's sections in order, and the ones whose anchor never appeared. */
    sections(): StepOrder<ReviewSection>;
    /** The registered label, or null when the frame's own stays. */
    saveLabel(): SaveLabel | null;
    /** In registration order. */
    headerBadges(): readonly HeaderBadge[];
    /** In registration order. */
    savedPanels(): readonly SavedPanelContribution[];
}

/** The places that hold one answer for the whole wizard, and how many answers a set of contributions gives each. */
const SINGLE: Readonly<Record<string, (contributions: SlotContributions) => number>> = Object.freeze({
    'primary button label': (contributions) => contributions.saveLabels.length,
    'saved panel title': (contributions) => contributions.savedPanels.filter((panel) => panel.title !== undefined).length,
    'saved panel text': (contributions) => contributions.savedPanels.filter((panel) => panel.text !== undefined).length,
});

export function createSlotRegistry(): SlotRegistry {
    const held: {
        sections: ReviewSection[];
        saveLabels: SaveLabel[];
        headerBadges: HeaderBadge[];
        savedPanels: SavedPanelContribution[];
    } = { sections: [], saveLabels: [], headerBadges: [], savedPanels: [] };

    const check = (contributions: SlotContributions): void => {
        for (const [slot, count] of Object.entries(SINGLE)) {
            if (count(contributions) + count(held) > 1) {
                throw new SlotTakenError(slot);
            }
        }
        const ids = new Set(held.sections.map((section) => section.id));
        for (const section of contributions.sections) {
            if (ids.has(section.id)) {
                throw new SlotTakenError(`review section ${section.id}`);
            }
            ids.add(section.id);
        }
    };

    return Object.freeze({
        check,
        add: (contributions: SlotContributions): void => {
            check(contributions);
            held.sections.push(...contributions.sections);
            held.saveLabels.push(...contributions.saveLabels);
            held.headerBadges.push(...contributions.headerBadges);
            held.savedPanels.push(...contributions.savedPanels);
        },
        sections: (): StepOrder<ReviewSection> => orderSteps(held.sections),
        saveLabel: (): SaveLabel | null => held.saveLabels[0] ?? null,
        headerBadges: (): readonly HeaderBadge[] => Object.freeze([...held.headerBadges]),
        savedPanels: (): readonly SavedPanelContribution[] => Object.freeze([...held.savedPanels]),
    });
}

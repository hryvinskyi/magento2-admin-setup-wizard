/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import type { SaveReport } from '../../application/save-all.ts';
import type { HeaderBadgeView, ReviewSection, SavedFact, SavedLinks } from '../slots.ts';
/** The closing step's sections in order; a section whose anchor never appeared is logged and left out. */
export declare function useReviewSections(): readonly ReviewSection[];
/** The primary button's label a plug-in gives for the draft as it stands; null for the frame's own. */
export declare function useSaveLabel(): string | null;
/** A badge the header shows, with its place among the registered badges, which stays while badges come and go. */
export interface ShownHeaderBadge extends HeaderBadgeView {
    readonly position: number;
}
/** The header's badges for the draft as it stands, read again whenever a badge announces that its own state changed. */
export declare function useHeaderBadges(): readonly ShownHeaderBadge[];
/** What the plug-ins add to the saved panel; the frame draws its own title, line and facts where they give none. */
export interface SavedPanelView {
    /** A plug-in's title; null keeps the frame's. */
    readonly title: string | null;
    /** A plug-in's line under the title; null keeps the frame's. */
    readonly text: string | null;
    /** Every plug-in's facts, in registration order, for after the frame's own. */
    readonly facts: readonly SavedFact[];
    /** Every plug-in's lists of ways on, in registration order. */
    readonly links: readonly SavedLinks[];
}
/** The saved panel's parts from the plug-ins, read with the draft after the save and the save's report. */
export declare function useSavedPanel(report: SaveReport): SavedPanelView;

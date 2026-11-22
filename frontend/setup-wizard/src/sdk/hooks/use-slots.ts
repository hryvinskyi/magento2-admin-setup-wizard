/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * What the plug-ins put into the frame's own parts, read for the shell and the kit's header: the closing step's
 * sections, the primary button's label, the header's badges and the saved panel's parts.
 *
 * Every function a plug-in gave is called with the draft as it stands, through the page's fault log: one that throws,
 * or answers something the frame cannot draw (a badge variant the kit does not have, a fact that is not text), is
 * logged once and leaves its part out, and the frame draws its own part without it. A section whose anchor never
 * appeared is logged once and not drawn.
 */
import { useEffect, useMemo } from 'preact/hooks';
import type { SaveReport } from '../../application/save-all.ts';
import { useRuntimeValue } from '../context.tsx';
import type { BadgeVariant } from '@hryvinskyi/admin-ui';
import type { WizardRuntime } from '../runtime.ts';
import type {
    HeaderBadge,
    HeaderBadgeView,
    ReviewSection,
    SavedFact,
    SavedLink,
    SavedLinks,
    SavedPanelContext,
} from '../slots.ts';
import { useChangeCount, type Subscribe } from './use-change-count.ts';
import { summaryContext } from './use-step-navigation.ts';
import { useWizard } from './use-wizard.ts';

/** The kit badge's variants: a variant outside them would draw an unstyled badge. */
const BADGE_VARIANTS = {
    neutral: true,
    source: true,
    fixed: true,
    override: true,
    on: true,
    off: true,
    recommended: true,
    code: true,
    warn: true,
} as const satisfies { readonly [K in BadgeVariant]: true };

const isBadgeVariant = (value: string): value is BadgeVariant => Object.hasOwn(BADGE_VARIANTS, value);

/** @throws TypeError when the value is not text: the frame would have nothing to print */
function text(value: string, what: string): string {
    if (typeof value !== 'string') {
        throw new TypeError(`${what} is not text`);
    }
    return value;
}

/** A plug-in's text, or null when it gave none (or only blanks), which keeps the frame's own. */
function ownText(value: string | null, what: string): string | null {
    return value === null || text(value, what).trim() === '' ? null : value;
}

/** @throws RangeError for a variant the kit's badge does not have */
function checkedBadge(view: HeaderBadgeView | null): HeaderBadgeView | null {
    if (view === null) {
        return null;
    }
    if (!isBadgeVariant(view.variant)) {
        throw new RangeError(`The badge variant ${String(view.variant)} is not one of the kit's`);
    }
    return { variant: view.variant, text: text(view.text, 'The badge text') };
}

const checkedFact = (fact: SavedFact): SavedFact =>
    ({ label: text(fact.label, 'A fact\'s label'), value: text(fact.value, 'A fact\'s value') });

const checkedLink = (link: SavedLink): SavedLink => ({
    title: text(link.title, 'A link\'s title'),
    ...(link.meta === undefined ? {} : { meta: text(link.meta, 'A link\'s line') }),
    href: text(link.href, 'A link\'s address'),
    action: text(link.action, 'A link\'s text'),
});

function checkedLinks(links: SavedLinks | null): SavedLinks | null {
    if (links === null) {
        return null;
    }
    return {
        ...(links.heading === undefined ? {} : { heading: text(links.heading, 'A list\'s heading') }),
        ...(links.subtitle === undefined ? {} : { subtitle: text(links.subtitle, 'A list\'s line') }),
        ...(links.icon === undefined ? {} : { icon: text(links.icon, 'A list\'s glyph') }),
        items: links.items.map(checkedLink),
    };
}

/** The closing step's sections in order; a section whose anchor never appeared is logged and left out. */
export function useReviewSections(): readonly ReviewSection[] {
    const { runtime } = useRuntimeValue();
    const order = useMemo(() => runtime.slots.sections(), [runtime]);
    useEffect(() => {
        order.unplaced.forEach((section) => runtime.faults.report(
            `The wizard review section ${section.id} follows ${String(section.after)}, which is not there`,
        ));
    }, [order, runtime]);
    return order.placed;
}

/** The primary button's label a plug-in gives for the draft as it stands; null for the frame's own. */
export function useSaveLabel(): string | null {
    const { runtime } = useRuntimeValue();
    const { state, view } = useWizard();
    return useMemo((): string | null => {
        const label = runtime.slots.saveLabel();
        if (label === null) {
            return null;
        }
        const context = summaryContext(view, runtime.translator, state.draft);
        return runtime.faults.guarded('primary button label', null, () => ownText(label(context), 'The label'));
    }, [runtime, view, state.draft]);
}

/** The badge's subscription behind the fault log: one that throws follows nothing, and the header keeps working. */
function guardedSubscribe(runtime: WizardRuntime, subject: string, badge: HeaderBadge): Subscribe | null {
    const subscribe = badge.subscribe;
    if (subscribe === undefined) {
        return null;
    }
    return (listener: () => void): (() => void) => {
        const unsubscribe = runtime.faults.guarded(`${subject} subscription`, null, () => subscribe(listener));
        return (): void => {
            if (unsubscribe !== null) {
                runtime.faults.guarded(`${subject} unsubscription`, undefined, unsubscribe);
            }
        };
    };
}

/** A badge the header shows, with its place among the registered badges, which stays while badges come and go. */
export interface ShownHeaderBadge extends HeaderBadgeView {
    readonly position: number;
}

/** The header's badges for the draft as it stands, read again whenever a badge announces that its own state changed. */
export function useHeaderBadges(): readonly ShownHeaderBadge[] {
    const { runtime } = useRuntimeValue();
    const { state, view } = useWizard();
    const badges = useMemo(() => runtime.slots.headerBadges(), [runtime]);
    const sources = useMemo(
        (): readonly Subscribe[] => badges.flatMap((badge, index) => {
            const subscribe = guardedSubscribe(runtime, `header badge ${index + 1}`, badge);
            return subscribe === null ? [] : [subscribe];
        }),
        [badges, runtime],
    );
    const changes = useChangeCount(sources);
    return useMemo((): readonly ShownHeaderBadge[] => {
        const context = summaryContext(view, runtime.translator, state.draft);
        return badges.flatMap((badge, index): ShownHeaderBadge[] => {
            const shown = runtime.faults.guarded(`header badge ${index + 1}`, null, () => checkedBadge(badge.badge(context)));
            return shown === null ? [] : [{ ...shown, position: index }];
        });
    }, [badges, view, state.draft, runtime, changes]);
}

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
export function useSavedPanel(report: SaveReport): SavedPanelView {
    const { runtime } = useRuntimeValue();
    const { state, view } = useWizard();
    return useMemo((): SavedPanelView => {
        const context: SavedPanelContext = { ...summaryContext(view, runtime.translator, state.draft), report };
        const panels = runtime.slots.savedPanels();
        const { guarded } = runtime.faults;
        const firstText = (part: 'title' | 'text', what: string): string | null => {
            for (const [index, panel] of panels.entries()) {
                const read = panel[part];
                if (read !== undefined) {
                    return guarded(`saved panel ${index + 1} ${part}`, null, () => ownText(read(context), what));
                }
            }
            return null;
        };
        return {
            title: firstText('title', 'The title'),
            text: firstText('text', 'The line'),
            facts: panels.flatMap((panel, index): readonly SavedFact[] => {
                const facts = panel.facts;
                return facts === undefined
                    ? []
                    : guarded(`saved panel ${index + 1} facts`, [], () => facts(context).map(checkedFact));
            }),
            links: panels.flatMap((panel, index): SavedLinks[] => {
                const links = panel.links;
                const shown = links === undefined
                    ? null
                    : guarded(`saved panel ${index + 1} links`, null, () => checkedLinks(links(context)));
                return shown === null ? [] : [shown];
            }),
        };
    }, [runtime, view, state.draft, report]);
}

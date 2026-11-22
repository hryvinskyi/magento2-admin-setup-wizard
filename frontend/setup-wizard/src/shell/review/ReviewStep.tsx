/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The shell's closing step, "Review and save": every pending change side by side with what is stored, and what the
 * last save did to each. The frame draws its heading, the stepper and the footer around it; Save all lives in the
 * footer, so this step only reads where the save stands:
 *
 * - nothing pending: "Nothing to save";
 * - changes pending: what the last save came to, when it left anything unsaved (each request that failed as a whole,
 *   an ended session with Retry; partial, or nothing saved), what holds Save all back with a way to each step, and
 *   the table of changes grouped by step. Each change can be discarded on its own, or all of them at once. A row
 *   the last save did not store stays, its outcome beside it; a stored one has left the table;
 * - everything stored: the saved panel — how many changes were saved and where, and what the plug-ins add to it.
 *
 * Under the table, or under "Nothing to save", come the sections the plug-ins registered, in their order, each in a
 * boundary of its own; once everything is stored they are not shown. An item row naming a scope the wizard does not
 * hold is reported once and shown without one.
 *
 * Discarding moves focus to the table's title, or to "Nothing to save" once nothing is left.
 */
import type { JSX } from 'preact';
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
    requireStepId,
    reviewRows,
    useFaultLog,
    useReviewSections,
    useSave,
    useScope,
    useStepNavigation,
    useT,
    useWizard,
    type ClosingStep,
    type DraftItemId,
    type ReviewSection,
    type ScopeId,
    type StepBlocker,
    type StepNavigation,
    type ScopeBinding,
} from '@hryvinskyi/admin-setup-wizard';
import { BlockedSteps } from './BlockedSteps.tsx';
import { ChangesTable, TABLE_TITLE_ID } from './ChangesTable.tsx';
import { PartBoundary } from '../PartBoundary.tsx';
import { EMPTY_TITLE_ID, EmptyState, SavedPanel } from './ReviewStates.tsx';
import { groupLines, reviewLines } from './review-lines.ts';
import { SaveMessages } from './SaveMessages.tsx';
import { useRetryAfterSignIn } from './use-retry-after-sign-in.ts';

/** The plug-ins' sections, each in a boundary of its own: one that fails says so in its place. */
function Sections({ sections }: { readonly sections: readonly ReviewSection[] }): JSX.Element {
    return (
        <>
            {sections.map((section) => {
                const Section = section.component;
                return (
                    <PartBoundary key={section.id} part={`review section ${section.id}`}>
                        <Section />
                    </PartBoundary>
                );
            })}
        </>
    );
}

type BlockerOf<K extends StepBlocker['kind']> = Extract<StepBlocker, { readonly kind: K }>;

interface Moves {
    readonly scope: ScopeBinding;
    readonly navigation: StepNavigation;
}

type Go<K extends StepBlocker['kind']> = (blocker: BlockerOf<K>, moves: Moves) => void;

/** How each blocker's step is opened: a step's settings at the scope of their problems, an item's step as it is. */
const GO: { readonly [K in StepBlocker['kind']]: Go<K> } = {
    settings: (blocker, moves) => {
        moves.scope.select(blocker.scope.id);
        moves.navigation.visit(blocker.step.id);
    },
    item: (blocker, moves) => moves.navigation.visit(blocker.step.id),
};

function goTo<K extends StepBlocker['kind']>(blocker: BlockerOf<K> & { readonly kind: K }, moves: Moves): void {
    const go: Go<K> = GO[blocker.kind];
    go(blocker, moves);
}

export function ReviewStep(): JSX.Element {
    const translator = useT();
    const { state, dispatch } = useWizard();
    const navigation = useStepNavigation();
    const scope = useScope();
    const save = useSave();
    const faults = useFaultLog();
    const sections = useReviewSections();
    const report = 'report' in save.status ? save.status.report : null;
    const retry = useRetryAfterSignIn(report?.session === 'renewed', save.save);

    const unknownScope = useCallback((item: DraftItemId, row: string, at: ScopeId): void => faults.report(
        `The wizard draft item ${item} names the scope ${at} on its review row ${row}, which the wizard does not hold`,
    ), [faults]);
    const lines = useMemo(
        () => reviewLines(state.draft, reviewRows(state.draft), translator, unknownScope),
        [state.draft, translator, unknownScope],
    );
    const order = useMemo(() => navigation.steps.map((view) => view.step.id), [navigation.steps]);
    const groups = useMemo(() => groupLines(lines, order), [lines, order]);

    const root = useRef<HTMLDivElement | null>(null);
    const [discards, setDiscards] = useState(0);
    useEffect(() => {
        if (discards === 0) {
            return;
        }
        const container = root.current;
        const target = container?.querySelector(`#${TABLE_TITLE_ID}`) ?? container?.querySelector(`#${EMPTY_TITLE_ID}`);
        if (target instanceof HTMLElement) {
            target.focus();
        }
    }, [discards]);
    const discarded = (): void => setDiscards((count) => count + 1);

    if (lines.length === 0 && save.status.status === 'saved') {
        return (
            <div class="admin-setup-wizard-review-step">
                <SavedPanel report={save.status.report} tree={state.draft.snapshot.tree} translator={translator} />
            </div>
        );
    }

    return (
        <div ref={root} class="admin-setup-wizard-review-step">
            {lines.length === 0 ? <EmptyState translator={translator} /> : (
                <>
                    {report === null || save.status.status !== 'failed'
                        ? null
                        : <SaveMessages report={report} retry={retry} translator={translator} />}
                    {save.blockers.length === 0 ? null : (
                        <BlockedSteps
                            blockers={save.blockers}
                            translator={translator}
                            onGo={(blocker) => goTo(blocker, { scope, navigation })}
                        />
                    )}
                    <ChangesTable
                        lines={lines}
                        groups={groups}
                        steps={navigation.steps}
                        outcomeOf={save.outcomeOf}
                        translator={translator}
                        onDiscard={(line) => {
                            dispatch({ type: 'discardChange', ref: line.ref });
                            discarded();
                        }}
                        onDiscardAll={() => {
                            dispatch({ type: 'discardAll' });
                            discarded();
                        }}
                    />
                </>
            )}
            <Sections sections={sections} />
        </div>
    );
}

/** The shell's one closing step: placed after every plug-in's step. */
export const REVIEW_STEP: ClosingStep = Object.freeze({
    id: requireStepId('review'),
    icon: 'fact_check',
    title: 'frame.step.review.title',
    intro: 'frame.step.review.intro',
    component: ReviewStep,
});

/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The wizard's frame: the header with the ways out, the scope bar, the stepper beside (or, narrow, above) the current
 * step under its heading, and the footer with Back, the unsaved count and the primary action.
 *
 * - The primary action is Continue on every step but the last, and Save all on the last (or the label a plug-in gives
 *   for the draft as it stands). Nothing is stored before Save all; Save all stays available while anything is
 *   unsaved, also after a save that stored only part of it, unless something holds it back (the last step names
 *   what).
 * - While a save is in flight nothing can be edited and no step or scope opened, so what is sent is what is shown;
 *   the footer says the save is under way.
 * - Leaving through Close or Advanced settings, or closing the tab, asks first while anything is unsaved. Both lead
 *   to the page the server built for the current scope, read from the current session each time.
 * - Opening a step moves focus to its title; a refused Continue moves it to the first field with a problem.
 * - A step that fails to render is said in its place; the rest of the wizard keeps working.
 * - The header shows the badges the plug-ins registered.
 *
 * The frame names no step and no feature: it shows whatever steps were registered, in their order.
 */
import type { JSX } from 'preact';
import { useMemo, useRef } from 'preact/hooks';
import {
    Footer,
    FrameHeader,
    iconOr,
    reviewRows,
    ScopeBar,
    StepHeading,
    Stepper,
    useLeaveGuard,
    useSave,
    useSaveLabel,
    useStepNavigation,
    useT,
    useWizard,
    type FooterProps,
    type SaveStatus,
    type Translator,
} from '@hryvinskyi/admin-setup-wizard';
import { PartBoundary } from './PartBoundary.tsx';
import { useContainerNarrow } from './use-container-narrow.ts';
import { useFocusOnRefusal, useFocusOnStepChange } from './use-step-focus.ts';

const HEADING_ID = 'admin-setup-wizard-step-title';

/** The footer's status line: that a save is under way, what is unsaved, or that everything was saved. */
function footerStatus(
    unsaved: number,
    save: SaveStatus,
    isLast: boolean,
    translator: Translator,
): FooterProps['status'] {
    if (save.status === 'saving') {
        return { text: translator.t('frame.action.saving'), dirty: true };
    }
    if (unsaved > 0) {
        const text = translator.tn('frame.footer.unsaved', unsaved);
        return isLast ? { text, dirty: true } : { text, note: translator.t('frame.footer.unsaved_note'), dirty: true };
    }
    const settled = save.status === 'saved' ? 'frame.footer.all_saved' : 'frame.footer.none';
    return { text: translator.t(settled), dirty: false };
}

export function App(): JSX.Element {
    const frame = useRef<HTMLDivElement | null>(null);
    const content = useRef<HTMLElement | null>(null);
    const narrow = useContainerNarrow(frame);
    const translator = useT();
    const { t, n } = translator;
    const navigation = useStepNavigation();
    const { state, dirty } = useWizard();
    const guard = useLeaveGuard(dirty);
    const save = useSave();
    const saveLabel = useSaveLabel();
    const unsaved = useMemo(() => reviewRows(state.draft).length, [state.draft]);

    const current = navigation.current;
    const step = current.step;
    const Step = step.component;
    const title = useFocusOnStepChange(step.id);
    const refused = useFocusOnRefusal(content, title);
    const saving = save.status.status === 'saving';
    const canSave = unsaved > 0 && save.blockers.length === 0;

    const onContinue = (): void => {
        const held = navigation.issues.length > 0 || navigation.itemIssues.length > 0;
        navigation.continue();
        if (held) {
            refused();
        }
    };

    return (
        <div
            ref={frame}
            class="admin-setup-wizard-frame"
            data-layout={narrow ? 'narrow' : 'wide'}
            aria-busy={saving ? true : undefined}
        >
            <FrameHeader guard={guard} />
            <ScopeBar />
            <div class="admin-setup-wizard-body">
                {narrow ? null : <Stepper narrow={false} />}
                <div class="admin-setup-wizard-main">
                    {narrow ? <Stepper narrow /> : null}
                    <section
                        ref={content}
                        class="admin-setup-wizard-content"
                        aria-labelledby={HEADING_ID}
                        inert={saving}
                    >
                        <StepHeading
                            id={HEADING_ID}
                            titleRef={title}
                            icon={iconOr(step.icon)}
                            counter={t('frame.step.counter', n(current.number), n(navigation.steps.length))}
                            title={t(step.title)}
                            intro={step.intro === undefined ? undefined : t(step.intro)}
                            skip={step.skippable === true && !navigation.isLast
                                ? { label: t('frame.action.skip'), onSkip: navigation.skip }
                                : undefined}
                        />
                        <PartBoundary key={step.id} part={`step ${step.id}`}>
                            <Step />
                        </PartBoundary>
                    </section>
                    <Footer
                        back={{
                            label: t('frame.action.back'),
                            onClick: navigation.back,
                            disabled: navigation.isFirst || saving,
                        }}
                        status={footerStatus(unsaved, save.status, navigation.isLast, translator)}
                        primary={navigation.isLast
                            ? {
                                label: saving ? t('frame.action.saving') : saveLabel ?? t('frame.action.save_all'),
                                icon: 'save',
                                onClick: save.save,
                                disabled: !canSave,
                                busy: saving,
                            }
                            : {
                                label: t('frame.action.continue'),
                                icon: 'arrow_forward',
                                onClick: onContinue,
                                disabled: false,
                                busy: false,
                            }}
                    />
                </div>
            </div>
        </div>
    );
}

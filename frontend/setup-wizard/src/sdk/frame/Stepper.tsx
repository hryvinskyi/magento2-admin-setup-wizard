/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The steps, in order, as a navigation landmark: wide, a vertical list under a progress bar, each step with its
 * marker, title, status in words and summary line; narrow, a wrapping row of chips above the content. Every step
 * can be visited; the current one is marked `aria-current="step"`. A status is always said in words (visibly in
 * the wide list, to assistive technology in the chips) and drawn with its own marker glyph, never by colour alone.
 * While a save is in flight no step can be visited.
 */
import type { JSX } from 'preact';
import type { StepStatus } from '../../domain/steps.ts';
import type { Translator } from '../i18n/translator.ts';
import { useT } from '../hooks/use-runtime.ts';
import { useStepNavigation, type StepView } from '../hooks/use-step-navigation.ts';
import { useEditLock } from '../hooks/use-wizard.ts';
import { Icon, type IconName } from '@hryvinskyi/admin-ui';

/** The marker glyph per status; a step without one shows its number. */
const MARKER = {
    todo: null,
    current: null,
    done: 'check',
    attention: 'priority_high',
    skipped: 'redo',
} as const satisfies Record<StepStatus, IconName | null>;

/** The status in words; the current step that needs a look says both. */
const STATUS_PHRASE = {
    todo: 'frame.step.status.todo',
    current: 'frame.step.status.current',
    done: 'frame.step.status.done',
    attention: 'frame.step.status.attention',
    skipped: 'frame.step.status.skipped',
} as const satisfies Record<StepStatus, string>;

function statusText(item: StepView, translator: Translator): string {
    return item.status === 'current' && item.attention
        ? translator.t('frame.step.status.current_attention')
        : translator.t(STATUS_PHRASE[item.status]);
}

function Marker({ item, size }: { readonly item: StepView; readonly size: 14 | 18 }): JSX.Element {
    const glyph = MARKER[item.status];
    return (
        <span class="admin-setup-wizard-step__marker" aria-hidden="true">
            {glyph === null ? item.number : <Icon name={glyph} size={size} />}
        </span>
    );
}

export interface StepperProps {
    /** Chips above the content instead of the side list. */
    readonly narrow: boolean;
}

export function Stepper({ narrow }: StepperProps): JSX.Element {
    const translator = useT();
    const navigation = useStepNavigation();
    const locked = useEditLock();
    const total = navigation.steps.length;
    const percent = total === 0 ? 0 : Math.round((navigation.completed / total) * 100);

    if (narrow) {
        return (
            <nav class="admin-setup-wizard-chips" aria-label={translator.t('frame.stepper.label')}>
                {navigation.steps.map((item) => (
                    <button
                        key={item.step.id}
                        type="button"
                        class="admin-setup-wizard-chip"
                        data-status={item.status}
                        aria-current={item.status === 'current' ? 'step' : undefined}
                        disabled={locked}
                        onClick={() => navigation.visit(item.step.id)}
                    >
                        <Marker item={item} size={14} />
                        <span>{translator.t(item.step.title)}</span>
                        <span class="hui-sr-only">{statusText(item, translator)}</span>
                    </button>
                ))}
            </nav>
        );
    }

    const count = translator.t('frame.stepper.progress_count', translator.n(navigation.completed), translator.n(total));
    return (
        <nav class="admin-setup-wizard-stepper" aria-label={translator.t('frame.stepper.label')}>
            <div class="admin-setup-wizard-stepper__progress">
                <div class="admin-setup-wizard-stepper__progress-head">
                    <span>{translator.t('frame.stepper.progress')}</span>
                    <span>{count}</span>
                </div>
                <div
                    class="admin-setup-wizard-stepper__bar"
                    role="progressbar"
                    aria-label={translator.t('frame.stepper.progress')}
                    aria-valuemin={0}
                    aria-valuemax={total}
                    aria-valuenow={navigation.completed}
                >
                    <div class="admin-setup-wizard-stepper__fill" style={{ width: `${percent}%` }} />
                </div>
            </div>
            <ol class="admin-setup-wizard-stepper__list">
                {navigation.steps.map((item) => (
                    <li key={item.step.id} class="admin-setup-wizard-stepper__item" data-progress={item.progress}>
                        <button
                            type="button"
                            class="admin-setup-wizard-step"
                            data-status={item.status}
                            aria-current={item.status === 'current' ? 'step' : undefined}
                            disabled={locked}
                            onClick={() => navigation.visit(item.step.id)}
                        >
                            <Marker item={item} size={18} />
                            <span class="admin-setup-wizard-step__text">
                                <span class="admin-setup-wizard-step__title">{translator.t(item.step.title)}</span>
                                <span class="admin-setup-wizard-step__status">{statusText(item, translator)}</span>
                                {item.summary === null
                                    ? null
                                    : <span class="admin-setup-wizard-step__summary">{item.summary}</span>}
                            </span>
                        </button>
                    </li>
                ))}
            </ol>
        </nav>
    );
}

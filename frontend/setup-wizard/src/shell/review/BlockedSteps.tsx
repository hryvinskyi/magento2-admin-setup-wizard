/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * What holds Save all back, each named with its step and a way to open that step: a step with problems at a scope
 * that has pending changes (opened at that scope), and a pending draft item with issues on a step (the item's own
 * words). Announced the moment it appears.
 */
import type { JSX } from 'preact';
import { Button, Icon, type StepBlocker, type Translator } from '@hryvinskyi/admin-setup-wizard';
import { scopeName } from './setting-wording.ts';

type BlockerOf<K extends StepBlocker['kind']> = Extract<StepBlocker, { readonly kind: K }>;

interface BlockerParts {
    readonly key: string;
    readonly text: string;
    /** The item's own words for its issues; null for a step's settings, whose problems show on their fields. */
    readonly detail: string | null;
}

type Describe<K extends StepBlocker['kind']> = (blocker: BlockerOf<K>, translator: Translator) => BlockerParts;

const DESCRIBE: { readonly [K in StepBlocker['kind']]: Describe<K> } = {
    settings: (blocker, translator) => ({
        key: `settings ${blocker.scope.id} ${blocker.step.id}`,
        text: translator.t(
            'frame.review.blocked.item',
            translator.t(blocker.step.title),
            scopeName(blocker.scope, translator),
        ),
        detail: null,
    }),
    item: (blocker, translator) => ({
        key: `item ${blocker.item} ${blocker.step.id}`,
        text: translator.t(blocker.step.title),
        detail: translator.list(blocker.issues.map((issue) => issue.message)),
    }),
};

function partsOf<K extends StepBlocker['kind']>(
    blocker: BlockerOf<K> & { readonly kind: K },
    translator: Translator,
): BlockerParts {
    const describe: Describe<K> = DESCRIBE[blocker.kind];
    return describe(blocker, translator);
}

export interface BlockedStepsProps {
    readonly blockers: readonly StepBlocker[];
    readonly translator: Translator;
    /** Opens the step that holds the save back, at the scope of its problems for a step's settings. */
    readonly onGo: (blocker: StepBlocker) => void;
}

export function BlockedSteps({ blockers, translator, onGo }: BlockedStepsProps): JSX.Element {
    const { t, n } = translator;
    return (
        <div class="hui-strip" data-tone="warning" role="alert">
            <Icon name="warning" size={22} filled class="hui-strip__icon" />
            <div class="hui-strip__text">
                <p class="admin-setup-wizard-blocked__title">{t('frame.review.blocked')}</p>
                <ul class="admin-setup-wizard-blocked">
                    {blockers.map((blocker) => {
                        const parts = partsOf(blocker, translator);
                        return (
                            <li key={parts.key} class="admin-setup-wizard-blocked__item">
                                <span class="admin-setup-wizard-blocked__text">
                                    <span>{parts.text}</span>
                                    {parts.detail === null
                                        ? null
                                        : <span class="admin-setup-wizard-blocked__detail">{parts.detail}</span>}
                                </span>
                                <Button variant="tertiary" onClick={() => onGo(blocker)}>
                                    {t('frame.action.go_to_step', n(blocker.number))}
                                </Button>
                            </li>
                        );
                    })}
                </ul>
            </div>
        </div>
    );
}

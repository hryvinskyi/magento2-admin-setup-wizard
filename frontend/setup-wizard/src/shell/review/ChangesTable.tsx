/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The pending changes as a table with column and row headers: one body per step, each row with the setting, the
 * value stored now, the new value with what the last save did to it, and the scope with a way to discard the change.
 * Everything can be discarded at once, asked once more in place: the question takes focus, Escape or "Keep them"
 * puts it away and returns focus to where it was asked.
 */
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import {
    Button,
    Icon,
    iconOr,
    type IconName,
    type RowOutcome,
    type ScopeType,
    type StepView,
    type Translator,
} from '@hryvinskyi/admin-setup-wizard';
import { scopeCount, type LineScope, type ReviewGroup, type ReviewLine } from './review-lines.ts';
import { outcomeMark } from './save-wording.ts';

export const TABLE_TITLE_ID = 'admin-setup-wizard-review-title';

const SCOPE_ICON = {
    default: 'public',
    website: 'storefront',
    store: 'translate',
} as const satisfies Record<ScopeType, IconName>;

function ScopeBadge({ scope }: { readonly scope: LineScope }): JSX.Element {
    const variant = scope.type === 'default' ? 'hui-badge' : 'hui-badge hui-badge--override';
    return (
        <span class={`${variant} admin-setup-wizard-badge--scope`}>
            <Icon name={SCOPE_ICON[scope.type]} size={14} />
            {scope.name}
        </span>
    );
}

function Outcome({ outcome, translator }: {
    readonly outcome: RowOutcome;
    readonly translator: Translator;
}): JSX.Element {
    const mark = outcomeMark(outcome, translator);
    return (
        <span class="admin-setup-wizard-review__outcome" data-tone={mark.tone}>
            <Icon name={mark.tone === 'saved' ? 'check_circle' : 'error'} size={16} filled />
            <span>{mark.text}</span>
        </span>
    );
}

interface ChangeRowProps {
    readonly line: ReviewLine;
    readonly outcome: RowOutcome | null;
    readonly translator: Translator;
    readonly onDiscard: () => void;
}

function ChangeRow({ line, outcome, translator, onDiscard }: ChangeRowProps): JSX.Element {
    const { t } = translator;
    const discardLabel = line.scope === null
        ? t('frame.review.discard_row.unscoped', line.label)
        : t('frame.review.discard_row', line.label, line.scope.name);
    return (
        <tr class="admin-setup-wizard-review__row" data-outcome={outcome?.kind}>
            <th scope="row" class="admin-setup-wizard-review__label">{line.label}</th>
            <td class="admin-setup-wizard-review__current">
                <span class="admin-setup-wizard-review__struck">{line.current}</span>
                {line.currentNote === null
                    ? null
                    : <span class="admin-setup-wizard-review__sub">{line.currentNote}</span>}
            </td>
            <td class="admin-setup-wizard-review__arrow" aria-hidden="true"><Icon name="arrow_forward" size={18} /></td>
            <td class="admin-setup-wizard-review__new">
                <span class="admin-setup-wizard-review__value">{line.next}</span>
                {line.nextNote === null ? null : <span class="admin-setup-wizard-review__sub">{line.nextNote}</span>}
                {outcome === null ? null : <Outcome outcome={outcome} translator={translator} />}
            </td>
            <td class="admin-setup-wizard-review__scope">
                {line.scope === null ? null : <ScopeBadge scope={line.scope} />}
                <Button variant="link" onClick={onDiscard} label={discardLabel}>{t('frame.review.discard')}</Button>
            </td>
        </tr>
    );
}

/** "Discard all", asked once more in place before every pending change is dropped. */
function DiscardAll({ translator, onDiscardAll }: {
    readonly translator: Translator;
    readonly onDiscardAll: () => void;
}): JSX.Element {
    const { t } = translator;
    const [asking, setAsking] = useState(false);
    const opener = useRef<HTMLButtonElement | null>(null);
    const keep = useRef<HTMLButtonElement | null>(null);
    // Focus follows the question: onto it when it is asked, back to where it was asked when it is put away.
    const asked = useRef(false);
    useEffect(() => {
        if (asking) {
            asked.current = true;
            keep.current?.focus();
        } else if (asked.current) {
            opener.current?.focus();
        }
    }, [asking]);

    if (!asking) {
        return (
            <button
                ref={opener}
                type="button"
                class="hui-button hui-button--tertiary"
                onClick={() => setAsking(true)}
            >
                {t('frame.review.discard_all')}
            </button>
        );
    }
    return (
        <span
            class="admin-setup-wizard-review__confirm"
            role="group"
            aria-label={t('frame.review.discard_all.confirm')}
            onKeyDown={(event) => {
                if (event.key === 'Escape') {
                    event.preventDefault();
                    setAsking(false);
                }
            }}
        >
            <span>{t('frame.review.discard_all.confirm')}</span>
            <button type="button" class="hui-button hui-button--tertiary" onClick={onDiscardAll}>
                {t('frame.review.discard_all.yes')}
            </button>
            <button ref={keep} type="button" class="hui-button hui-button--link" onClick={() => setAsking(false)}>
                {t('frame.review.discard_all.no')}
            </button>
        </span>
    );
}

interface GroupHeading {
    readonly icon: IconName;
    readonly label: string;
}

function headingOf(group: ReviewGroup, steps: readonly StepView[], translator: Translator): GroupHeading {
    const view = steps.find((candidate) => candidate.step.id === group.step);
    if (view === undefined) {
        return { icon: iconOr(undefined), label: translator.t('frame.review.group.other') };
    }
    return {
        icon: iconOr(view.step.icon),
        label: translator.t('frame.review.group', translator.n(view.number), translator.t(view.step.title)),
    };
}

/** "2 changes · 1 scope"; only the count of changes when none of them has a scope. */
function countText(lines: readonly ReviewLine[], translator: Translator): string {
    const changes = translator.tn('frame.changes', lines.length);
    const scopes = scopeCount(lines);
    return scopes === 0
        ? changes
        : translator.t('frame.review.count', changes, translator.tn('frame.review.scopes', scopes));
}

export interface ChangesTableProps {
    readonly lines: readonly ReviewLine[];
    readonly groups: readonly ReviewGroup[];
    readonly steps: readonly StepView[];
    readonly outcomeOf: (id: string) => RowOutcome | null;
    readonly translator: Translator;
    readonly onDiscard: (line: ReviewLine) => void;
    readonly onDiscardAll: () => void;
}

export function ChangesTable(props: ChangesTableProps): JSX.Element {
    const { lines, groups, steps, outcomeOf, translator, onDiscard, onDiscardAll } = props;
    const { t } = translator;
    return (
        <div class="admin-setup-wizard-review">
            <div class="admin-setup-wizard-review__head">
                <div class="admin-setup-wizard-review__title">
                    <span class="hui-card__tile"><Icon name="difference" size={20} /></span>
                    <h3 id={TABLE_TITLE_ID} tabIndex={-1}>{t('frame.review.changes')}</h3>
                </div>
                <div class="admin-setup-wizard-review__counters">
                    <span class="admin-setup-wizard-review__count">{countText(lines, translator)}</span>
                    <DiscardAll translator={translator} onDiscardAll={onDiscardAll} />
                </div>
            </div>
            <table class="admin-setup-wizard-review__table" aria-labelledby={TABLE_TITLE_ID}>
                <thead>
                    <tr>
                        <th scope="col">{t('frame.review.column.setting')}</th>
                        <th scope="col">{t('frame.review.column.current')}</th>
                        <td class="admin-setup-wizard-review__arrow" aria-hidden="true" />
                        <th scope="col">{t('frame.review.column.new')}</th>
                        <th scope="col">{t('frame.scope.label')}</th>
                    </tr>
                </thead>
                {groups.map((group) => {
                    const heading = headingOf(group, steps, translator);
                    return (
                        <tbody key={group.step ?? ''}>
                            <tr class="admin-setup-wizard-review__group">
                                <th scope="rowgroup" colSpan={5}>
                                    <Icon name={heading.icon} size={18} />
                                    {heading.label}
                                </th>
                            </tr>
                            {group.lines.map((line) => (
                                <ChangeRow
                                    key={line.id}
                                    line={line}
                                    outcome={outcomeOf(line.id)}
                                    translator={translator}
                                    onDiscard={() => onDiscard(line)}
                                />
                            ))}
                        </tbody>
                    );
                })}
            </table>
        </div>
    );
}

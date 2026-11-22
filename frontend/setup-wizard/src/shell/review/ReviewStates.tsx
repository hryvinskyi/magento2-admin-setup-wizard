/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The review's two states without a table: nothing to save, and everything saved.
 *
 * Everything saved is a panel with a title and a line (the frame's: how many changes the save stored; or a plug-in's),
 * the facts — the frame's two, how many changes were saved and at which scopes, then every plug-in's — and the ways
 * on the plug-ins give: a list without a heading sits inside the panel under its head, one with a heading is a card
 * of its own after it. The header carries the frame's own ways out, so the panel repeats none of them.
 */
import type { JSX } from 'preact';
import {
    Icon,
    iconOr,
    useSavedPanel,
    type SavedFact,
    type SavedLink,
    type SavedLinks,
    type SaveReport,
    type ScopeTree,
    type Translator,
} from '@hryvinskyi/admin-setup-wizard';
import { tallyOf } from './save-wording.ts';
import { scopeName } from './setting-wording.ts';

export const EMPTY_TITLE_ID = 'admin-setup-wizard-review-empty';

/**
 * Nothing to save: a card drawn as the kit draws a card with nothing in it, its title a heading the step moves the
 * focus to when it opens.
 */
export function EmptyState({ translator }: { readonly translator: Translator }): JSX.Element {
    return (
        <div class="hui-card">
            <div class="hui-cardstate" data-tone="neutral">
                <span class="hui-cardstate__tile"><Icon name="done_all" size={26} /></span>
                <h3 id={EMPTY_TITLE_ID} class="hui-cardstate__title" tabIndex={-1}>
                    {translator.t('frame.review.nothing.title')}
                </h3>
                <p class="hui-cardstate__text">{translator.t('frame.review.nothing.text')}</p>
            </div>
        </div>
    );
}

/** The glyph of a card of ways on whose plug-in names none. */
const LINKS_ICON = 'checklist';

/** The names of the scopes the saved rows applied at, in the scope tree's order; a scope it no longer holds is left out. */
export function savedScopeNames(report: SaveReport, tree: ScopeTree, translator: Translator): readonly string[] {
    const scopes = new Set([...(report.scopes ?? new Map())]
        .filter(([row]) => report.rows.get(row)?.kind === 'saved')
        .map(([, scope]) => scope)
        .filter((scope) => tree.has(scope)));
    return [...scopes]
        .sort((first, second) => tree.indexOf(first) - tree.indexOf(second))
        .map((scope) => scopeName(tree.get(scope), translator));
}

function LinkRows({ items }: { readonly items: readonly SavedLink[] }): JSX.Element {
    return (
        <ul class="hui-list">
            {items.map((link) => (
                <li key={link.href} class="hui-list__row">
                    <div class="hui-list__main">
                        <span class="hui-list__title">{link.title}</span>
                        {link.meta === undefined ? null : <span class="hui-list__meta">{link.meta}</span>}
                    </div>
                    <div class="hui-list__aside">
                        <a class="hui-button hui-button--tertiary hui-button--anchor" href={link.href}>{link.action}</a>
                    </div>
                </li>
            ))}
        </ul>
    );
}

function LinksCard({ links, heading }: { readonly links: SavedLinks; readonly heading: string }): JSX.Element {
    return (
        <section class="hui-card">
            <div class="hui-card__head">
                <span class="hui-card__tile"><Icon name={iconOr(links.icon, LINKS_ICON)} size={20} /></span>
                <div class="hui-card__heading">
                    <h3 class="hui-card__title">{heading}</h3>
                    {links.subtitle === undefined ? null : <p class="hui-card__subtitle">{links.subtitle}</p>}
                </div>
            </div>
            <LinkRows items={links.items} />
        </section>
    );
}

export interface SavedPanelProps {
    readonly report: SaveReport;
    /** The scopes after the save, which name the scopes the saved changes applied at. */
    readonly tree: ScopeTree;
    readonly translator: Translator;
}

export function SavedPanel({ report, tree, translator }: SavedPanelProps): JSX.Element {
    const { t, tn, n } = translator;
    const parts = useSavedPanel(report);
    const total = tallyOf(report).saved;
    const scopes = savedScopeNames(report, tree, translator);
    const facts: readonly SavedFact[] = [
        { label: t('frame.success.fact.changes'), value: n(total) },
        {
            label: t('frame.success.fact.scopes'),
            value: scopes.length === 0 ? t('frame.success.scopes.none') : translator.list(scopes),
        },
        ...parts.facts,
    ];
    const inside = parts.links.filter((links) => links.heading === undefined);
    return (
        <>
            <div class="admin-setup-wizard-success" role="status">
                <div class="admin-setup-wizard-success__head">
                    <span class="admin-setup-wizard-success__tile"><Icon name="check" size={28} /></span>
                    <div class="admin-setup-wizard-success__titles">
                        <h3 class="admin-setup-wizard-success__title">{parts.title ?? tn('frame.success.count', total)}</h3>
                        <span class="admin-setup-wizard-success__text">{parts.text ?? t('frame.success.text')}</span>
                    </div>
                </div>
                <dl class="hui-facts admin-setup-wizard-success__facts">
                    {facts.map((fact, index) => (
                        <div key={index} class="hui-facts__item">
                            <dt class="hui-facts__label">{fact.label}</dt>
                            <dd class="hui-facts__value">{fact.value}</dd>
                        </div>
                    ))}
                </dl>
                {inside.map((links, index) => (
                    <div key={index} class="admin-setup-wizard-success__links"><LinkRows items={links.items} /></div>
                ))}
            </div>
            {parts.links.flatMap((links, index) => (links.heading === undefined
                ? []
                : [<LinksCard key={index} links={links} heading={links.heading} />]))}
        </>
    );
}

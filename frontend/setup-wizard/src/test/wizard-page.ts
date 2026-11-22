/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The page the admin page host prints for the fixture wizard (`Test/_contract/wizard-page.html`, a shared fixture of
 * both sides), placed into a test's document: the wizard's root as printed — its failure text, its loading line and
 * the island's document `{"kit": …, "page": <the page configuration>}` embedded tag-safe — without the page's
 * stylesheet links and scripts, which a test does not load.
 *
 * The printed page configuration carries the plug-in's phrases only; a test adds the frame's own, which every real page
 * carries, so nothing reads a missing phrase.
 */
import { readFileSync } from 'node:fs';
import { CONFIG_SELECTOR, ROOT_SELECTOR } from '../boot.tsx';
import { FRAME_PHRASE_KEYS, phrasesOf } from './fixtures/page-config.ts';
import { withField } from './fixtures/wire-state.ts';

const PAGE = new URL('../../../../Test/_contract/wizard-page.html', import.meta.url);

/** A phrase for every key of the frame's shared list, each its own key. */
export const FRAME_PHRASES: Readonly<Record<string, string>> = phrasesOf(FRAME_PHRASE_KEYS);

/** The printed root, parsed inert: the page's stylesheet links are never connected to a document, so none loads. */
function printedRoot(): Element {
    const printed = document.createElement('template');
    printed.innerHTML = readFileSync(PAGE, 'utf8');
    const root = printed.content.querySelector(ROOT_SELECTOR);
    if (!(root instanceof HTMLElement) || root.querySelector(CONFIG_SELECTOR) === null) {
        throw new Error(`${PAGE.pathname} holds no wizard root with its document`);
    }
    return root;
}

/**
 * Appends the printed wizard root to `document.body`, its page configuration's phrases extended by `phrases`, and
 * returns the root.
 */
export function placeWizardPage(document: Document, phrases: Readonly<Record<string, string>>): HTMLElement {
    const placed = document.importNode(printedRoot(), true);
    const script = placed.querySelector(CONFIG_SELECTOR);
    if (!(placed instanceof HTMLElement) || script === null) {
        throw new Error(`${PAGE.pathname} holds no wizard root with its document`);
    }
    script.textContent = JSON.stringify(Object.entries(phrases)
        .reduce((patched, [key, text]) => withField(patched, ['page', 'phrases', key], text), printedDocument()));
    document.body.append(placed);
    return placed;
}

/** The island's document the printed page embeds, parsed. */
export function printedDocument(): unknown {
    const value: unknown = JSON.parse(printedRoot().querySelector(CONFIG_SELECTOR)?.textContent ?? '');
    return value;
}

/** The page configuration the printed page embeds: the document's page part. */
export function printedConfig(): unknown {
    const document = printedDocument();
    const page: unknown = typeof document === 'object' && document !== null ? Reflect.get(document, 'page') : undefined;
    return page;
}

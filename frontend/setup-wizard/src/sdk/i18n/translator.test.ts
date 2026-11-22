/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createTranslator, type Translator } from './translator.ts';

function translator(locale: string, phrases: Record<string, string>, missing: string[] = []): Translator {
    return createTranslator({
        locale,
        phrases: new Map(Object.entries(phrases)),
        onMissing: (key) => void missing.push(key),
    });
}

describe('the wizard\'s translator', () => {
    it('takes a setting\'s own validation message before the general one', () => {
        const t = translator('en_US', {
            'error.reference_code.format': 'Use REF-XXXX',
            'frame.error.format': 'Wrong format',
        });

        assert.equal(t.issue('reference_code', 'format'), 'Use REF-XXXX');
        assert.equal(t.issue('contact_host', 'format'), 'Wrong format');
    });

    it('reports a validation code the frame has no message for, once, and shows its key', () => {
        const missing: string[] = [];
        const t = translator('en_US', {}, missing);

        assert.equal(t.issue('contact_host', 'odd'), 'frame.error.odd');
        assert.equal(t.issue('contact_host', 'odd'), 'frame.error.odd');
        assert.deepEqual(missing, ['frame.error.odd']);
    });

    it('words everything else as the kit\'s translator does, in the admin\'s locale', () => {
        const t = translator('de_DE', { 'frame.step.counter': 'Schritt %1 von %2', 'changes.one': '%1 Änderung' });

        assert.equal(t.t('frame.step.counter', 2, 5), 'Schritt 2 von 5');
        assert.equal(t.tn('changes', 1), '1 Änderung');
        assert.equal(t.n(1234.5), '1.234,5');
        assert.equal(t.list(['Main', 'Second', 'Third']), 'Main, Second und Third');
    });
});

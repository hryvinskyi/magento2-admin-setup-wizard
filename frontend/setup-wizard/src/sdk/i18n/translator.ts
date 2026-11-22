/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The wizard's wording: the admin UI kit's translator over the page's phrases (placeholders, plural forms, numbers and
 * lists the locale's way, a missing key shown as itself and reported once), with the one thing a wizard adds — the
 * message for a validation code on a setting.
 *
 * A validation code on a setting reads the setting's own message when a plug-in contributed one
 * (`error.<setting>.<code>`), else the frame's message for the code (`frame.error.<code>`).
 */
import {
    createTranslator as createKitTranslator,
    type Translator as KitTranslator,
    type TranslatorOptions,
} from '@hryvinskyi/admin-ui';

export type { PhraseParam, TranslatorOptions } from '@hryvinskyi/admin-ui';

export interface Translator extends KitTranslator {
    /** The message for a validation code on a setting: `error.<setting>.<code>`, else `frame.error.<code>`. */
    issue(settingKey: string, code: string): string;
}

/** The frame's own messages for the validation codes every setting may report. */
const FRAME_ERROR_PREFIX = 'frame.error.';

export function createTranslator(options: TranslatorOptions): Translator {
    const kit = createKitTranslator(options);
    return Object.freeze({
        t: kit.t,
        tn: kit.tn,
        n: kit.n,
        list: kit.list,
        issue: (settingKey: string, code: string): string => {
            const specific = `error.${settingKey}.${code}`;
            return kit.t(options.phrases.has(specific) ? specific : `${FRAME_ERROR_PREFIX}${code}`);
        },
    });
}

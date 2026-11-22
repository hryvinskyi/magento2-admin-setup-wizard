/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * How a setting's value reads in the review, chosen by the setting's kind: a flag as Yes or No, a choice as its
 * option's label (a value with no option of its own as it is), text and numbers as typed, and a secret only as
 * whether one is stored or that the one typed will replace it — its text never. A blank value reads as Empty. A scope
 * reads by its name, the default scope by a short word. Every word comes through the translator.
 */
import {
    flagOf,
    isEmptyValue,
    textOf,
    type Scope,
    type SettingDefinition,
    type SettingKind,
    type SettingValue,
    type Translator,
} from '@hryvinskyi/admin-setup-wizard';

type Wording = (definition: SettingDefinition, value: SettingValue, translator: Translator) => string;

const orEmpty = (text: string, translator: Translator): string =>
    (text.trim() === '' ? translator.t('frame.review.empty') : text);

/** Whether the value is replacement text typed for a secret, rather than what the store reports. */
const isReplacement = (value: SettingValue): boolean => typeof value === 'object' && 'replace' in value;

/** What each kind reads as; a closed set, so a new kind does not compile until it has its wording. */
const WORDING = {
    flag: (_definition, value, translator) =>
        translator.t(flagOf(value) ? 'frame.review.flag.yes' : 'frame.review.flag.no'),
    choice: (definition, value, translator) => {
        const text = textOf(value);
        return orEmpty(definition.options.find((option) => option.value === text)?.label ?? text, translator);
    },
    text: (_definition, value, translator) => orEmpty(textOf(value), translator),
    number: (_definition, value, translator) => orEmpty(textOf(value), translator),
    secret: (_definition, value, translator) => {
        if (isEmptyValue(value)) {
            return translator.t('frame.review.empty');
        }
        return translator.t(isReplacement(value) ? 'frame.review.secret.replace' : 'frame.review.secret');
    },
} as const satisfies { readonly [K in SettingKind]: Wording };

/** A setting's value as the review shows it. A secret says only whether one is stored or will be replaced. */
export function settingValueText(definition: SettingDefinition, value: SettingValue, translator: Translator): string {
    return WORDING[definition.kind](definition, value, translator);
}

/** A scope's name: the server's name for a website or store view, a short word for the default scope. */
export function scopeName(scope: Pick<Scope, 'type' | 'name'>, translator: Translator): string {
    return scope.type === 'default' ? translator.t('frame.field.reach.default') : scope.name;
}

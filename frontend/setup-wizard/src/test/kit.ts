/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The admin UI kit as a test provides it around the wizard: the admin's locale, and the kit's own phrases each read as
 * its key, so a test finds a kit component's words by the kit's key (`kit.switch.yes`) as it finds the frame's.
 */
import { createTranslator, type Kit } from '@hryvinskyi/admin-ui';

/** Every phrase the kit asks for, worded as its own key. */
class KeysAsPhrases extends Map<string, string> {
    override get(key: string): string {
        return key;
    }

    override has(): boolean {
        return true;
    }
}

export function testKit(): Kit {
    return {
        locale: 'en_US',
        translator: createTranslator({
            locale: 'en_US',
            phrases: new KeysAsPhrases(),
            onMissing: (key: string): void => {
                throw new Error(`The test kit lacks no phrase, yet ${key} was reported missing`);
            },
        }),
    };
}

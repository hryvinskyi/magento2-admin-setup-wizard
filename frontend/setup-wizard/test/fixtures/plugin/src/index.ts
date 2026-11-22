/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * A wizard step plug-in, written the way another package writes one: it imports the wizard only through its bare
 * specifier, type-checks against the published declarations, and the page loads it by the specifier its
 * contribution names, calling its default export with the SDK.
 *
 * It adds one step, the rule that the store name is required, and one draft item; its data is read here, once. It
 * fills every place of the frame's own parts a plug-in may fill: a section of the closing step, the primary button's
 * label while its rows are switched, the saved panel's title, a fact and a way on, and a badge in the header.
 */
import type { PluginRegister } from '@hryvinskyi/admin-setup-wizard';
import { createIdentityStep, STORE_NAME } from './IdentityStep.tsx';
import { parsePluginData } from './plugin-data.ts';
import { createRowsItem, IDENTITY_STEP } from './rows-item.ts';
import { createRowsSection } from './RowsSection.tsx';

const register: PluginRegister = (sdk) => {
    const data = parsePluginData(sdk.extensionData('test_plugin'));
    const item = createRowsItem(sdk.translator);
    sdk.registerDraftItem(item);
    sdk.registerStep({
        id: IDENTITY_STEP,
        icon: 'store',
        title: 'test.step.title',
        intro: 'test.step.intro',
        component: createIdentityStep(item, data),
        summary: (context) => context.t.t('test.step.intro', context.itemState(item).stored.size),
    });
    sdk.registerRequirement(STORE_NAME, () => true);
    sdk.registerReviewSection({ id: 'rows', component: createRowsSection(item) });
    sdk.registerSaveLabel((context) => (context.itemState(item).edits.size > 0 ? context.t.t('test.save.label') : null));
    sdk.registerSavedPanel({
        title: (context) => context.t.t('test.saved.title'),
        facts: (context) => [{ label: context.t.t('test.saved.rows'), value: context.t.n(context.itemState(item).stored.size) }],
        links: (context) => ({
            heading: context.t.t('test.saved.next'),
            items: [{ title: context.t.t('test.saved.link'), href: 'https://admin.test/rows', action: context.t.t('test.saved.open') }],
        }),
    });
    sdk.registerHeaderBadge({
        badge: (context) => ([...context.itemState(item).stored.values()].some((enabled) => enabled)
            ? { variant: 'on', text: context.t.t('test.badge.on') }
            : { variant: 'off', text: context.t.t('test.badge.off') }),
    });
};

export default register;

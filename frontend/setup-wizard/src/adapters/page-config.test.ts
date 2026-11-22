/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { itemId } from '../test/fixtures/ids.ts';
import { contractPageConfig } from '../test/fixtures/page-config.ts';
import { withField } from '../test/fixtures/wire-state.ts';
import { isContractError } from '@hryvinskyi/admin-ui';
import { parsePageConfig } from './page-config.ts';

describe('the page configuration', () => {
    it('accepts the canonical document the server prints, every part read', () => {
        const config = parsePageConfig(contractPageConfig());

        assert.deepEqual(config.wizard, {
            id: 'test_wizard',
            title: 'Set up the test feature',
            breadcrumbs: ['Stores', 'Test feature', 'Setup'],
            icon: 'sliders',
            reach: 'store',
        });
        assert.equal(config.session.formKey, 'aBcD1234eFgH5678');
        assert.equal(
            config.session.endpoints.save,
            'https://admin.test/admin/hryvinskyi_setup_wizard/wizard/save/id/test_wizard/key/0f1e2d/',
        );
        assert.equal(
            config.session.endpoints.items.get(itemId('test_item'))?.get('save'),
            'https://admin.test/admin/test/item/save/key/3c4b5a/',
        );
        assert.deepEqual([...config.session.links.advanced.keys()], ['default', 'website:1', 'store:1']);
        assert.deepEqual([...config.session.links.close.keys()], ['default', 'website:1', 'store:1']);
        assert.equal(config.locale, 'en_US');
        assert.equal(config.phrases.get('test.step.intro'), 'The name and city %1 shows.');
        assert.equal(config.phrases.size, 4);
        assert.deepEqual(config.plugins, [{ id: 'test_plugin', module: '@test/wizard-plugin' }]);
        assert.equal(config.initialScope, 'website:1');
        assert.deepEqual(config.state.tree.scopes.map((scope) => scope.id), ['default', 'website:1', 'store:1']);
        assert.deepEqual([...config.state.settings.keys()], ['store_name']);
        assert.deepEqual([...config.state.items], [['test_item', { rows: [{ code: 'one', enabled: true }] }]]);
        assert.deepEqual([...config.extensions], [['test_plugin', { default: { limit: 3 }, 'store:1': { limit: 5 } }]]);
    });

    const broken: readonly (readonly [string, readonly (string | number)[], unknown, string])[] = [
        ['no wizard', ['wizard'], undefined, '$.wizard'],
        ['a wizard id of the wrong type', ['wizard', 'id'], 42, '$.wizard.id'],
        ['an unknown reach', ['wizard', 'reach'], 'galaxy', '$.wizard.reach'],
        ['an icon that is no glyph name', ['wizard', 'icon'], 'Big Icon', '$.wizard.icon'],
        ['breadcrumbs that are no list', ['wizard', 'breadcrumbs'], 'Stores', '$.wizard.breadcrumbs'],
        ['a blank place of the trail', ['wizard', 'breadcrumbs', 1], ' ', '$.wizard.breadcrumbs[1]'],
        ['no form key', ['formKey'], undefined, '$.formKey'],
        ['an empty save address', ['endpoints', 'save'], '', '$.endpoints.save'],
        ['an item endpoint of the wrong type', ['endpoints', 'items', 'test_item', 'save'], 3,
            '$.endpoints.items["test_item"]["save"]'],
        ['a link for something that is no scope', ['links', 'close', 'nowhere'], 'https://admin.test/',
            '$.links.close["nowhere"]'],
        ['no locale', ['locale'], undefined, '$.locale'],
        ['a phrase that is no text', ['phrases', 'frame.loading'], 3, '$.phrases["frame.loading"]'],
        ['plug-ins that are no list', ['plugins'], { test_plugin: '@test/wizard-plugin' }, '$.plugins'],
        ['a plug-in without a module', ['plugins', 0, 'module'], undefined, '$.plugins[0].module'],
        ['a plug-in id that is no id', ['plugins', 0, 'id'], 'Test Plugin', '$.plugins[0].id'],
        ['an initial scope the state lacks', ['initialScope'], 'store:9', '$.initialScope'],
        ['an initial scope that is no scope id', ['initialScope'], 'everywhere', '$.initialScope'],
        ['a state without scopes', ['state', 'scopes'], undefined, '$.state.scopes'],
        ['an item slice that is no object', ['state', 'items', 'test_item'], [1], '$.state.items["test_item"]'],
        ['extension data that is no object', ['extensions'], [], '$.extensions'],
        ['extension data under something that is no plug-in id', ['extensions', 'Test-Plugin'], {},
            '$.extensions["Test-Plugin"]'],
        ['a state wider than the wizard\'s reach', ['wizard', 'reach'], 'default', '$.state.scopes[1]'],
    ];

    for (const [what, path, replacement, expected] of broken) {
        it(`names ${expected} for ${what}`, () => {
            assert.throws(
                () => parsePageConfig(withField(contractPageConfig(), path, replacement)),
                (error: unknown) => isContractError(error) && error.path === expected,
            );
        });
    }

    it('reads a document without breadcrumbs as a wizard with no trail', () => {
        assert.deepEqual(parsePageConfig(withField(contractPageConfig(), ['wizard', 'breadcrumbs'], undefined)).wizard.breadcrumbs, []);
    });

    it('refuses two plug-ins under one id, naming the second', () => {
        const document = withField(contractPageConfig(), ['plugins', 1], { id: 'test_plugin', module: '@test/other' });

        assert.throws(
            () => parsePageConfig(document),
            (error: unknown) => isContractError(error) && error.path === '$.plugins[1].id',
        );
    });

    it('refuses a document that is no object at all', () => {
        assert.throws(() => parsePageConfig('[]'), (error: unknown) => isContractError(error) && error.path === '$');
    });
});

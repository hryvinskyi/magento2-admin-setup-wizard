/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createBrowserNavigator, type BrowserWindow } from './browser-navigator.ts';

describe('browser navigator', () => {
    it('leaves through the window\'s location, and asks the window to confirm leaving', () => {
        const assigned: string[] = [];
        const asked: string[] = [];
        const window: BrowserWindow = {
            location: { assign: (url) => void assigned.push(url) },
            confirm: (message) => {
                asked.push(message);
                return false;
            },
        };
        const navigator = createBrowserNavigator(window);

        navigator.go('https://admin.test/close/');
        assert.equal(navigator.confirmLeave('Leave with unsaved changes?'), false);
        assert.deepEqual(assigned, ['https://admin.test/close/']);
        assert.deepEqual(asked, ['Leave with unsaved changes?']);
    });
});

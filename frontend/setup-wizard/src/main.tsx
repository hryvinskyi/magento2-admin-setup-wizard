/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The wizard's entry module, built into wizard.js and loaded by the page as its island's entry module. It wires the
 * browser — fetch, the window, the console as the log, `import()` for the step plug-ins the page's import map
 * resolves — and starts the wizard's island on the page with the frame, no built-in step of any feature, and the
 * review as the one closing step. The only module that does anything when imported.
 */
import { createBrowserNavigator, type Logger } from '@hryvinskyi/admin-setup-wizard';
import { startWizard } from './boot.tsx';
import { App } from './shell/App.tsx';
import { REVIEW_STEP } from './shell/review/ReviewStep.tsx';

const logger: Logger = {
    error: (message: string, detail?: unknown): void => console.error(message, detail),
};

startWizard({
    App,
    builtIns: [],
    closing: [REVIEW_STEP],
    importModule: (specifier: string): Promise<unknown> => import(specifier),
    fetch: (url: string, init: RequestInit): Promise<Response> => fetch(url, init),
    navigator: createBrowserNavigator(window),
    logger,
});

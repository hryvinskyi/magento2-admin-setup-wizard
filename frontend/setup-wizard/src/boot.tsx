/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * Starting the wizard on a page: the admin UI kit's island start finds each root of the island `admin-setup-wizard`,
 * reads the kit's part of the document and provides the kit; for each root the wizard reads the page part — its page
 * configuration — builds the page's runtime, lets the shell register its own steps, loads the step plug-ins the
 * configuration names, lets each register, and renders.
 *
 * - Each root mounts once, however often starting is asked for, whether the document is still loading or long
 *   finished (the island start's promise).
 * - A document that cannot be read shows the root's failure text (the island start's); so does a page configuration
 *   that cannot be read, the details, with the first wrong path, going to the log. Nothing half-read reaches the
 *   screen.
 * - While the plug-ins load the root shows the loading line the server printed.
 * - A plug-in that fails to load, exports no register function or cannot register is logged with its id and left
 *   out whole; the rest of the wizard works. So is a plug-in that has not loaded by the deadline (the wizard does not
 *   wait for it forever), and a step whose anchor never appeared.
 * - A wizard in which no step but the shell's closing ones could be placed does not start, and shows the failure text.
 *
 * Shared pieces come only through the SDK's and the kit's bare specifiers, so this bundle holds no copy of them.
 */
import type { ComponentChildren, ComponentType, JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { isContractError, startIsland } from '@hryvinskyi/admin-ui';
import {
    applyPlugin,
    createWizardRuntime,
    parsePageConfig,
    WizardProvider,
    type ClosingStep,
    type Fetch,
    type Logger,
    type Navigator,
    type PageConfig,
    type PluginReference,
    type PluginRegister,
    type WizardRuntime,
} from '@hryvinskyi/admin-setup-wizard';

/** The island's name: the root's `data-role`, and the prefix of the document's and the loading line's. */
export const ISLAND_NAME = 'admin-setup-wizard';
/** The element the wizard renders into; the server prints a loading line inside it. */
export const ROOT_SELECTOR = `[data-role="${ISLAND_NAME}"]`;
/** The island's document as JSON, a child of the root: `{"kit": …, "page": <the page configuration>}`. */
export const CONFIG_SELECTOR = `[data-role="${ISLAND_NAME}-config"]`;
/** The loading line inside the root; it shows the failure text when the wizard cannot start. */
export const LOADING_SELECTOR = `[data-role="${ISLAND_NAME}-loading"]`;
/** The root's attribute holding the translated text shown when the wizard cannot start. */
export const FAILED_TEXT_ATTRIBUTE = 'data-failed-text';

/** How long the wizard waits for a plug-in module to load before it starts without it. */
export const PLUGIN_DEADLINE_MS = 15_000;

export interface BootDependencies {
    /** The shell, rendered inside the provider. */
    readonly App: ComponentType;
    /** The shell's own registrations, applied before any plug-in's. */
    readonly builtIns: readonly PluginRegister[];
    /** The shell's closing steps, placed after every plug-in's step in this order. */
    readonly closing: readonly ClosingStep[];
    /** Loads a plug-in module by the bare specifier the page's import map resolves. */
    readonly importModule: (specifier: string) => Promise<unknown>;
    readonly fetch: Fetch;
    readonly navigator: Navigator;
    readonly logger: Logger;
    /** How long to wait for each plug-in module; PLUGIN_DEADLINE_MS when left out. */
    readonly pluginDeadlineMs?: number;
}

/** The two lines the server printed for the root: while the wizard loads, and when it cannot start. */
interface StartLines {
    readonly loading: string;
    readonly failed: string;
}

/** A plug-in module that did not load by the deadline. */
class PluginDeadlineError extends Error {
    constructor(specifier: string, deadlineMs: number) {
        super(`${specifier} did not load within ${deadlineMs} ms`);
        this.name = 'PluginDeadlineError';
    }
}

/** Loads a plug-in module, or rejects once the deadline passed; the timer never outlives the race. */
function importWithin(dependencies: BootDependencies, specifier: string): Promise<unknown> {
    const deadlineMs = dependencies.pluginDeadlineMs ?? PLUGIN_DEADLINE_MS;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new PluginDeadlineError(specifier, deadlineMs)), deadlineMs);
    });
    return Promise.race([dependencies.importModule(specifier), deadline]).finally(() => clearTimeout(timer));
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
    typeof value === 'object' && value !== null;

function isPluginRegister(value: unknown): value is PluginRegister {
    return typeof value === 'function';
}

/** A plug-in module's `register`: its default export, when that is a function. */
function registerOf(module: unknown): PluginRegister | null {
    const register: unknown = isRecord(module) ? module['default'] : undefined;
    return isPluginRegister(register) ? register : null;
}

const named = (plugin: PluginReference): string => `The wizard plug-in ${plugin.id} (${plugin.module})`;

/** Loads every plug-in at once, then applies them in the configuration's order. */
async function loadPlugins(runtime: WizardRuntime, dependencies: BootDependencies): Promise<void> {
    const plugins = runtime.config.plugins;
    const loaded = await Promise.allSettled(plugins.map((plugin) => importWithin(dependencies, plugin.module)));
    plugins.forEach((plugin, index) => {
        const result = loaded[index];
        if (result === undefined || result.status === 'rejected') {
            dependencies.logger.error(`${named(plugin)} could not be loaded`, result?.reason);
            return;
        }
        const register = registerOf(result.value);
        if (register === null) {
            dependencies.logger.error(`${named(plugin)} exports no register function`);
            return;
        }
        try {
            applyPlugin(runtime, register);
        } catch (error) {
            dependencies.logger.error(`${named(plugin)} could not register`, error);
        }
    });
}

/** Logs every step whose anchor is not there, and refuses a wizard with no step but the closing ones. */
function checkPlacement(runtime: WizardRuntime, logger: Logger): void {
    const { placed, unplaced } = runtime.steps.ordered();
    unplaced.forEach((step) => logger.error(
        `The wizard step ${step.id} follows ${String(step.after)}, which is not there`,
    ));
    if (!placed.some((step) => !runtime.steps.isClosing(step.id))) {
        throw new Error('No wizard step but the closing ones could be placed');
    }
}

/** The line in place of the wizard while it loads, or once it cannot start. */
function StartLine({ text }: { readonly text: string }): JSX.Element {
    return <p class="hui-island__loading" data-role={`${ISLAND_NAME}-loading`} role="status">{text}</p>;
}

interface WizardStartProps {
    readonly runtime: WizardRuntime;
    readonly dependencies: BootDependencies;
    readonly lines: StartLines;
}

type StartPhase = 'loading' | 'ready' | 'failed';

/** Loads the plug-ins into the runtime, then draws the shell: the loading line until then, the failure text after. */
function WizardStart({ runtime, dependencies, lines }: WizardStartProps): JSX.Element {
    const [phase, setPhase] = useState<StartPhase>('loading');
    useEffect(() => {
        let current = true;
        loadPlugins(runtime, dependencies)
            .then(() => {
                checkPlacement(runtime, dependencies.logger);
                if (current) {
                    setPhase('ready');
                }
            })
            .catch((error: unknown) => {
                dependencies.logger.error('The wizard could not start', error);
                if (current) {
                    setPhase('failed');
                }
            });
        return () => {
            current = false;
        };
    }, [runtime, dependencies]);

    if (phase !== 'ready') {
        return <StartLine text={phase === 'failed' ? lines.failed : lines.loading} />;
    }
    const App = dependencies.App;
    return <WizardProvider runtime={runtime}><App /></WizardProvider>;
}

/** The two lines as the server printed them for the root, read before the island start replaces what it holds. */
function linesOf(root: HTMLElement): StartLines {
    return {
        loading: root.querySelector(LOADING_SELECTOR)?.textContent?.trim() ?? '',
        failed: root.getAttribute(FAILED_TEXT_ATTRIBUTE)?.trim() ?? '',
    };
}

/**
 * What the wizard draws into one root, from the page part of the island's document: the page configuration is read
 * and the runtime built at once; the plug-ins load once it is drawn.
 */
export function mountWizard(root: HTMLElement, page: unknown, dependencies: BootDependencies): ComponentChildren {
    const lines = linesOf(root);
    let config: PageConfig;
    try {
        config = parsePageConfig(page);
    } catch (error) {
        const where = isContractError(error) ? ` at ${error.path}` : '';
        dependencies.logger.error(`The wizard page configuration could not be read${where}`, error);
        return <StartLine text={lines.failed} />;
    }

    const runtime = createWizardRuntime(config, {
        fetch: dependencies.fetch,
        baseUrl: root.ownerDocument.baseURI,
        navigator: dependencies.navigator,
        logger: dependencies.logger,
        closing: dependencies.closing,
    });
    dependencies.builtIns.forEach((register) => applyPlugin(runtime, register));
    return <WizardStart runtime={runtime} dependencies={dependencies} lines={lines} />;
}

/** Starts the wizard on every root of the page, now or once the document has loaded. */
export function startWizard(dependencies: BootDependencies): void {
    startIsland({
        name: ISLAND_NAME,
        mount: (root: HTMLElement, page: unknown): ComponentChildren => mountWizard(root, page, dependencies),
        logger: dependencies.logger,
    });
}

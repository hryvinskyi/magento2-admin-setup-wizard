/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * Save all, bound to the page: the settings, then each pending draft item, every review row with its own outcome.
 *
 * A second call while a save is in flight does nothing (a double click sends one request); a save with nothing
 * pending, or held back by a blocker, sends nothing; leaving the page aborts the request in flight. A failed save is
 * never repeated on its own: the person decides, and every unsaved change is still there. A save that finds the
 * session expired renews it once, so the person's next save goes out with the renewed form key and addresses.
 */
import { useCallback, useEffect, useMemo, useRef } from 'preact/hooks';
import { isRequestError } from '@hryvinskyi/admin-ui';
import { saveAll, type RowOutcome, type SaveOutcome } from '../../application/save-all.ts';
import { isSaving, type SaveStatus, type WizardAction } from '../../application/wizard-store.ts';
import type { Logger } from '../../application/ports.ts';
import { hasPendingChanges } from '../../domain/diff.ts';
import { useRuntimeValue, useStoreValue } from '../context.tsx';
import { saveBlockersOf, type StepBlocker } from './use-save-blockers.ts';

export interface SaveBinding {
    readonly status: SaveStatus;
    /** What holds the save back now; while any remain, `save()` sends nothing. */
    readonly blockers: readonly StepBlocker[];
    /** The outcome of the last save for one review row (by its id); null when that save did not reach the row. */
    outcomeOf(rowId: string): RowOutcome | null;
    save(): void;
}

interface SettleContext {
    readonly dispatch: (action: WizardAction) => void;
    readonly logger: Logger;
}

type OutcomeOf<K extends SaveOutcome['kind']> = Extract<SaveOutcome, { readonly kind: K }>;

/** What each outcome does to the store; a failure that is not a request failure (a bug, a wrong answer) is logged. */
const SETTLE: { readonly [K in SaveOutcome['kind']]: (outcome: OutcomeOf<K>, context: SettleContext) => void } = {
    unchanged: (_outcome, context) => context.dispatch({ type: 'saveCancelled' }),
    settled: (outcome, context) => {
        outcome.causes
            .filter((cause) => !isRequestError(cause))
            .forEach((cause) => context.logger.error('Saving the wizard failed', cause));
        context.dispatch({ type: 'saveSettled', outcome });
    },
};

function settle<K extends SaveOutcome['kind']>(
    outcome: OutcomeOf<K> & { readonly kind: K },
    context: SettleContext,
): void {
    const handler: (outcome: OutcomeOf<K>, context: SettleContext) => void = SETTLE[outcome.kind];
    handler(outcome, context);
}

const NO_OUTCOMES: ReadonlyMap<string, RowOutcome> = new Map();

export function useSave(): SaveBinding {
    const value = useRuntimeValue();
    const { runtime } = value;
    const { state, dispatch, latest } = useStoreValue();
    const inFlight = useRef<AbortController | null>(null);
    useEffect(() => () => inFlight.current?.abort(), []);

    const blockers = useMemo(() => saveBlockersOf(value, state.draft), [value, state.draft]);
    const outcomes = 'report' in state.save ? state.save.report.rows : NO_OUTCOMES;

    const save = useCallback((): void => {
        const current = latest();
        if (inFlight.current !== null || isSaving(current) || !hasPendingChanges(current.draft)) {
            return;
        }
        if (saveBlockersOf(value, current.draft).length > 0) {
            return;
        }
        const controller = new AbortController();
        inFlight.current = controller;
        dispatch({ type: 'saveStarted' });
        const ports = { settings: runtime.settings, items: runtime.itemTransports, session: runtime.session };
        // Whatever happens, the save ends: a rejection is logged and the wizard is released with every edit kept, and
        // the in-flight request is forgotten in every path, so "Saving…" can never stay on the screen.
        void saveAll(ports)(current.draft, runtime.items.list(), controller.signal)
            .then((outcome) => settle(outcome, { dispatch, logger: runtime.logger }))
            .catch((error: unknown) => {
                runtime.logger.error('Saving the wizard failed', error);
                dispatch({ type: 'saveCancelled' });
            })
            .finally(() => {
                if (inFlight.current === controller) {
                    inFlight.current = null;
                }
            });
    }, [value, runtime, dispatch, latest]);

    return {
        status: state.save,
        blockers,
        outcomeOf: (rowId: string): RowOutcome | null => outcomes.get(rowId) ?? null,
        save,
    };
}

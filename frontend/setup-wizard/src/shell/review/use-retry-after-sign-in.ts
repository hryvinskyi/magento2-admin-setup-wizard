/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * Retrying a save after the admin session ended, once the person signed in again in another tab.
 *
 * The save that found the session ended already asked once for a fresh one. When that worked, retrying sends the
 * save again straight away, to the renewed addresses with the renewed form key. When it did not (the person had not
 * signed in yet), retrying asks for the session first and sends the save only once it is valid; while it is still
 * not valid, nothing is sent and the message stays. Every edit is kept either way, and the save sends only what is
 * still pending. Nothing here repeats a request on its own: each retry is the person's.
 */
import { useCallback, useState } from 'preact/hooks';
import { useSession } from '@hryvinskyi/admin-setup-wizard';

export interface RetryBinding {
    /** Whether the session is being asked for. */
    readonly busy: boolean;
    retry(): void;
}

/**
 * @param renewed whether the save that found the session ended renewed it
 * @param save sends what is still pending
 */
export function useRetryAfterSignIn(renewed: boolean, save: () => void): RetryBinding {
    const { renew } = useSession();
    const [busy, setBusy] = useState(false);
    const retry = useCallback((): void => {
        if (busy) {
            return;
        }
        if (renewed) {
            save();
            return;
        }
        setBusy(true);
        void renew().then((valid) => {
            setBusy(false);
            if (valid) {
                save();
            }
        });
    }, [busy, renewed, renew, save]);
    return { busy, retry };
}

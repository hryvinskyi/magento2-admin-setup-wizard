/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * What the settings save endpoint answers, as the wizard's use cases see it once an adapter has parsed the wire.
 */
import type { ScopeId } from '../domain/scope.ts';
import type { SettingKey } from '../domain/setting.ts';
import type { WizardSnapshot } from '../domain/snapshot.ts';

/**
 * One change's result. A failed change says why: `locked` (deployment configuration fixes the value, so it was not
 * attempted), `refused` (the field's own save rule refused the value, with that rule's message for the person when
 * it gave one) or `error` (the store failed; the details are in the server's log).
 */
export type SaveResult =
    | { readonly scope: ScopeId; readonly key: SettingKey; readonly status: 'saved' }
    | { readonly scope: ScopeId; readonly key: SettingKey; readonly status: 'failed'; readonly reason: 'locked' | 'error' }
    | {
        readonly scope: ScopeId;
        readonly key: SettingKey;
        readonly status: 'failed';
        readonly reason: 'refused';
        /** Written by the server for the person saving; null when the rule gave none. */
        readonly message: string | null;
    };

export type SaveFailureReason = Extract<SaveResult, { readonly status: 'failed' }>['reason'];

/** One result per change, in the order the changes were sent, and the snapshot the store holds after the save. */
export interface SaveResponse {
    readonly results: readonly SaveResult[];
    readonly snapshot: WizardSnapshot;
}

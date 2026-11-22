/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The plug-in's step, built from the SDK's kit: a card holding the store name as a setting field at the scope being
 * edited, its own rows with a switch each, and the row limit the server sent for the scope. Everything is read
 * through the SDK's hooks.
 */
import type { ComponentType, JSX } from 'preact';
import {
    Card,
    requireSettingKey,
    SettingField,
    Switch,
    TextInput,
    textOf,
    useDraftItem,
    useScope,
    useSetting,
    useT,
    type RegisteredDraftItem,
} from '@hryvinskyi/admin-setup-wizard';
import type { PluginData } from './plugin-data.ts';
import type { RowsState, RowSwitch } from './rows-item.ts';

export const STORE_NAME = requireSettingKey('store_name');

export function createIdentityStep(item: RegisteredDraftItem<RowsState, RowSwitch>, data: PluginData): ComponentType {
    return function IdentityStep(): JSX.Element {
        const name = useSetting(STORE_NAME);
        const rows = useDraftItem(item);
        const { scope, tree } = useScope();
        const t = useT();
        const limit = data.limitAt(tree, scope.id);
        const switched = new Map([...rows.state.stored, ...rows.state.edits]);
        return (
            <Card icon="storefront" title={t.t('test.step.title')}>
                <SettingField setting={name}>
                    {(control) => (
                        <TextInput
                            id={control.id}
                            value={textOf(name.value)}
                            onInput={name.set}
                            onBlur={control.onBlur}
                            disabled={control.disabled}
                            invalid={control.invalid}
                            describedBy={control.describedBy}
                        />
                    )}
                </SettingField>
                <p data-testid="identity">{`${String(name.value)} · ${switched.size} · ${limit ?? '-'}`}</p>
                <ul>
                    {[...switched].map(([code, enabled]) => (
                        <li key={code}>
                            <Switch
                                checked={enabled}
                                label={code}
                                size="small"
                                onChange={(next) => rows.edit({ code, enabled: next })}
                            />
                        </li>
                    ))}
                </ul>
            </Card>
        );
    };
}

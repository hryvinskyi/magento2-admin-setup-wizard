/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The plug-in's section of the closing step: how many rows its item switches, and a way back to its step. It reads
 * the draft item and the steps through the SDK's hooks, as a step does.
 */
import type { ComponentType, JSX } from 'preact';
import {
    Button,
    Card,
    useDraftItem,
    useStepNavigation,
    useT,
    type RegisteredDraftItem,
} from '@hryvinskyi/admin-setup-wizard';
import { IDENTITY_STEP, type RowsState, type RowSwitch } from './rows-item.ts';

export function createRowsSection(item: RegisteredDraftItem<RowsState, RowSwitch>): ComponentType {
    return function RowsSection(): JSX.Element {
        const rows = useDraftItem(item);
        const navigation = useStepNavigation();
        const { t } = useT();
        return (
            <Card icon="checklist" title={t('test.section.title')}>
                <p data-testid="rows-section">{t('test.section.text', rows.state.edits.size)}</p>
                <Button variant="tertiary" onClick={() => navigation.visit(IDENTITY_STEP)}>{t('test.section.go')}</Button>
            </Card>
        );
    };
}

/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * A shell for tests, standing in for the frame's own: a stepper of buttons naming each step, the current step's title
 * and its component. It reaches everything through the SDK's bare specifier, as a shell bundle does.
 */
import type { JSX } from 'preact';
import { useStepNavigation, useT } from '@hryvinskyi/admin-setup-wizard';

export function TestShell(): JSX.Element {
    const navigation = useStepNavigation();
    const t = useT();
    const Step = navigation.current.step.component;
    return (
        <section>
            <nav aria-label="steps">
                {navigation.steps.map((view) => (
                    <button type="button" key={view.step.id} onClick={() => navigation.visit(view.step.id)}>
                        {t.t(view.step.title)}
                    </button>
                ))}
            </nav>
            <h2>{t.t(navigation.current.step.title)}</h2>
            <Step />
        </section>
    );
}

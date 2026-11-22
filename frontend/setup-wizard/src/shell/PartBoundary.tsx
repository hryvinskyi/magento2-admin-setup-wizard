/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * Keeps one contributed part that fails to render — a step, a section of the closing step; a bug of its own, or a
 * hook asked for something the page does not hold, such as a draft item the server sent no state for — from taking
 * the wizard down: the failure goes to the log, the part's place says that it could not be shown, and the frame
 * (header, scope, stepper, footer, every other part) keeps working. Each part gets a boundary of its own, so opening
 * another step starts clean.
 */
import type { ComponentChildren, JSX } from 'preact';
import { useErrorBoundary } from 'preact/hooks';
import { MessageStrip, useLogger, useT } from '@hryvinskyi/admin-setup-wizard';

export interface PartBoundaryProps {
    /** Names the part in the log: `step basics`, `review section live`. */
    readonly part: string;
    readonly children: ComponentChildren;
}

export function PartBoundary({ part, children }: PartBoundaryProps): JSX.Element {
    const { t } = useT();
    const logger = useLogger();
    const [failure]: readonly [unknown, () => void] = useErrorBoundary((error: unknown): void => {
        logger.error(`The wizard ${part} failed to render`, error);
    });
    return failure === undefined ? <>{children}</> : <MessageStrip tone="error">{t('frame.step.failed')}</MessageStrip>;
}

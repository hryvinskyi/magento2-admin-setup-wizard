/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * Where focus goes as the person moves through the steps, so a keyboard or screen-reader user lands on what changed:
 *
 * - opening another step moves focus to its title, never on the first render (the page keeps its own focus then);
 * - a refused Continue moves focus to the first field the step marks invalid, or to the title when the problem is
 *   not on a field of its own.
 */
import { useCallback, useEffect, useRef, useState, type MutableRef } from 'preact/hooks';

/** The step title's element; focus moves to it whenever another step opens. */
export function useFocusOnStepChange(stepId: string): MutableRef<HTMLHeadingElement | null> {
    const title = useRef<HTMLHeadingElement | null>(null);
    const shown = useRef(stepId);
    useEffect(() => {
        if (shown.current !== stepId) {
            shown.current = stepId;
            title.current?.focus();
        }
    }, [stepId]);
    return title;
}

/** Call the returned function when Continue was refused; focus moves once the problems are on screen. */
export function useFocusOnRefusal(
    content: MutableRef<HTMLElement | null>,
    title: MutableRef<HTMLHeadingElement | null>,
): () => void {
    const [refusals, setRefusals] = useState(0);
    useEffect(() => {
        if (refusals === 0) {
            return;
        }
        const invalid = content.current?.querySelector('[aria-invalid="true"]');
        (invalid instanceof HTMLElement ? invalid : title.current)?.focus();
    }, [refusals, content, title]);
    return useCallback((): void => setRefusals((count) => count + 1), []);
}

/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The endpoints of one draft item besides its save — a test, a lookup — for its step's own calls, by the names the
 * item's provider gave them on the server. Every call reads the address from the session valid at that moment (an
 * address carries the session's secret key and is replaced when the session is renewed), carries the read deadline
 * and follows the caller's signal. An unknown name rejects with `MissingEndpointError`; nothing is sent twice.
 */
import { useMemo } from 'preact/hooks';
import type { ItemEndpoints } from '../../application/ports.ts';
import type { DraftItemId } from '../../domain/draft-item.ts';
import { useRuntimeValue } from '../context.tsx';

export function useItemEndpoints(item: { readonly id: DraftItemId }): ItemEndpoints {
    const { runtime } = useRuntimeValue();
    return useMemo(() => runtime.itemEndpoints(item.id), [runtime, item.id]);
}

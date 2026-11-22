/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import type { ItemEndpoints } from '../../application/ports.ts';
import type { DraftItemId } from '../../domain/draft-item.ts';
export declare function useItemEndpoints(item: {
    readonly id: DraftItemId;
}): ItemEndpoints;

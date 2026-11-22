/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The draft items the step plug-ins registered, in registration order: the draft holds their states in this order,
 * and saving everything sends them in it. The set is open: every plug-in registers into the one registry the
 * composition root created.
 *
 * Each item is held behind the guard of the registry's fault log, so whatever reads the list — the draft, the store,
 * saving everything — asks a broken item without breaking.
 */
import type { SavableItem } from '../application/draft-item-definition.ts';
import type { DraftItemId } from '../domain/draft-item.ts';
import type { FaultLog } from './faults.ts';
import { guardItem } from './item-guard.ts';

/** Two items with one id: the draft could hold only one of them, so registration fails loudly. */
export class DraftItemTakenError extends Error {
    readonly itemId: DraftItemId;

    constructor(itemId: DraftItemId) {
        super(`A draft item with id ${itemId} is already registered`);
        this.name = 'DraftItemTakenError';
        this.itemId = itemId;
    }
}

/** A plug-in registered an item the server sent no state for: the person may not open it, or its provider failed. */
export class MissingItemSliceError extends Error {
    readonly itemId: DraftItemId;

    constructor(itemId: DraftItemId) {
        super(`The server sent no state for the draft item ${itemId}`);
        this.name = 'MissingItemSliceError';
        this.itemId = itemId;
    }
}

export interface DraftItemRegistry {
    /** @throws DraftItemTakenError */
    register(item: SavableItem): void;
    has(id: DraftItemId): boolean;
    /** In registration order, each behind its guard. */
    list(): readonly SavableItem[];
}

export function createDraftItemRegistry(faults: FaultLog): DraftItemRegistry {
    const items: SavableItem[] = [];
    const has = (id: DraftItemId): boolean => items.some((item) => item.id === id);
    return Object.freeze({
        register: (item: SavableItem): void => {
            if (has(item.id)) {
                throw new DraftItemTakenError(item.id);
            }
            items.push(guardItem(item, faults));
        },
        has,
        list: (): readonly SavableItem[] => Object.freeze([...items]),
    });
}

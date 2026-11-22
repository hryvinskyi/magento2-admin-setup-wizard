/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * A draft item as a plug-in registers it: the model of its state (what the draft needs) and how it is saved (what
 * saving everything needs). `S` is the item's state, `E` one edit, `A` its endpoint's answer once parsed.
 *
 * The item is saved through its own endpoint, after the settings and separately from every other item: the calls
 * cannot be one transaction, so each reports its own outcome. Its save must be safe to send again — a person
 * presses save again after a timeout — which the item's endpoint guarantees by keying what it stores by what it is.
 * Nothing here repeats a request on its own.
 *
 * An item saved `last` (one that makes the rest live, such as switching a feature on) is sent after every other
 * item, and only once everything sent before it was stored; otherwise it stays pending for the next save.
 */
import type { DraftItem, DraftItemModel, FrameItem, ItemCell } from '../domain/draft-item.ts';
import { createDraftItem } from '../domain/draft-item.ts';
import type { ItemTransport } from './ports.ts';

/** Why the item's endpoint did not store one row, for the review row to show. */
export interface ItemRowRefusal {
    /** The item's own code. */
    readonly reason: string;
    /** Written by the server for the person saving; null when it gave none. */
    readonly message: string | null;
}

/** The item's state once its endpoint answered, and the rows the answer refused, keyed by review row key. */
export interface ItemRebase<S> {
    readonly state: S;
    readonly refused: ReadonlyMap<string, ItemRowRefusal>;
}

/**
 * When saving everything sends an item: `normal` after the settings, in registration order; `last` after every
 * `normal` item, in registration order, and only when the settings and every item sent before it were stored.
 */
export type SaveOrder = 'normal' | 'last';

export interface DraftItemSaving<S, A> {
    /** When the item is sent; left out, `normal`. */
    readonly saveOrder?: SaveOrder;
    /**
     * Sends the pending changes of `state` through the item's transport and parses the answer (a wrong shape throws
     * a contract error naming the path). Called only when the state is pending; sent once.
     */
    save(state: S, transport: ItemTransport, signal: AbortSignal): Promise<A>;
    /**
     * The state after the endpoint answered `answer` to what `sent` held: what the answer says is stored, with every
     * change it did not store still pending, and every change made in `current` since `sent` kept.
     */
    rebase(current: S, sent: S, answer: A): ItemRebase<S>;
}

/** Everything a plug-in registers for one draft item. */
export interface DraftItemDefinition<S, E, A> extends DraftItemModel<S, E>, DraftItemSaving<S, A> {}

/** How one item's answer settles the item's cell in the draft as it is when the answer is applied. */
export interface ItemSettlement {
    readonly cell: ItemCell;
    readonly refused: ReadonlyMap<string, ItemRowRefusal>;
}

/** An item as saving everything drives it: sealed cells in, a settlement out; the answer's type stays the item's. */
export interface SavableItem extends FrameItem {
    /** When saving everything sends the item; left out, `normal`. */
    readonly saveOrder?: SaveOrder;
    /** @throws whatever the item's save throws: a request error, a contract error, the signal's reason */
    send(sent: ItemCell, transport: ItemTransport, signal: AbortSignal): Promise<(current: ItemCell) => ItemSettlement>;
}

/** The registered item: the draft's handle, typed for its own plug-in, and the saving side. */
export interface RegisteredDraftItem<S, E> extends DraftItem<S, E>, SavableItem {}

/** Turns a plug-in's definition into the item the frame drives. */
export function defineDraftItem<S, E, A>(definition: DraftItemDefinition<S, E, A>): RegisteredDraftItem<S, E> {
    const item = createDraftItem(definition);
    const send = async (
        sent: ItemCell,
        transport: ItemTransport,
        signal: AbortSignal,
    ): Promise<(current: ItemCell) => ItemSettlement> => {
        const sentState = item.stateOf(sent);
        const answer = await definition.save(sentState, transport, signal);
        return (current: ItemCell): ItemSettlement => {
            const rebased = definition.rebase(item.stateOf(current), sentState, answer);
            return { cell: item.cellOf(rebased.state), refused: rebased.refused };
        };
    };
    return Object.freeze({ ...item, send, saveOrder: definition.saveOrder ?? 'normal' });
}

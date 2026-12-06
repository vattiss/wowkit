// Buttons of items: a food, a drink or a potion stays on the bars when the last one is gone, and nothing is to be done with it then.
import type { ActionBarsService } from "../action-bars.service";
import { attempt, attemptMulti } from "./protected-call.utils";
import { getReadable, getReadableId, isReadable } from "./secret-value.utils";

/** Items are looked up among the buttons of the spells, under numbers no spell has. */
const ITEM_BUTTON_KEYS = 1000000000;

/** What the buttons holding an item are found by (see ActionBarsService.findButtonsOf). */
export function getItemButtonKey(itemId: number): number {
    return ITEM_BUTTON_KEYS + itemId;
}

/** The item a button key is of (see getItemButtonKey); undefined for a spell's ID. */
export function findButtonKeyItem(key: number): number | undefined {
    return key > ITEM_BUTTON_KEYS ? key - ITEM_BUTTON_KEYS : undefined;
}

/** The item of this name, of those the client has seen (in the bags, or met since the login); undefined for none. */
export function findItemByName(name: string): number | undefined {
    const [didRead, id] = attemptMulti(() => C_Item.GetItemInfoInstant(name));
    return didRead ? getReadableId(id) : undefined;
}

/** Are any of the item in the bags? Yes while the client keeps the count secret. */
export function hasItemInBags(itemId: number): boolean {
    const count = getReadable(attempt(C_Item.GetItemCount, itemId));
    return count === undefined || count > 0;
}

/** Does the client know an item by this ID? */
export function isKnownItem(itemId: number): boolean {
    const [didRead, id] = attemptMulti(() => C_Item.GetItemInfoInstant(itemId));
    return didRead && getReadable(id) !== undefined;
}

/** Does the button hold an item of which the bags have none? Not when the client keeps the count secret. */
export function isOutOfItem(actionBars: ActionBarsService, button: ActionButton): boolean {
    const itemId = findButtonItem(actionBars, button);
    return itemId !== undefined && getReadable(attempt(C_Item.GetItemCount, itemId)) === 0;
}

/** The item the button holds; undefined for anything else, or while the client keeps it secret. */
export function findButtonItem(actionBars: ActionBarsService, button: ActionButton): number | undefined {
    const slot = actionBars.getActionSlot(button);
    if (slot === undefined) return undefined;
    const [didRead, kind, itemId] = attemptMulti(() => GetActionInfo(slot));
    if (!didRead || getReadable(kind) !== "item") return undefined;
    return getReadable(itemId) as number | undefined;
}

/** The spell an item casts when used; undefined when it has none, or the client does not say yet. */
export function findItemUseSpell(itemId: number): number | undefined {
    const [didRead, , spellId] = attemptMulti(() => C_Item.GetItemSpell(itemId));
    return didRead ? getReadableId(spellId) : undefined;
}

/** The name and icon of an item, as the client knows them. */
export function readItemLook(itemId: number): { name: string | undefined; iconId: number | undefined } {
    return { name: getReadable(attempt(C_Item.GetItemNameByID, itemId)), iconId: getReadable(attempt(C_Item.GetItemIconByID, itemId)) };
}

/** A texture key: a readable file ID or a lowercase path. */
export function readTextureKey(value: unknown): number | string | undefined {
    if (!isReadable(value) || value === 0 || value === "") return undefined;
    if (type(value) === "number" && (value as number) > 0) return value as number;
    if (type(value) === "string") return string.lower(value as string);
    return undefined;
}

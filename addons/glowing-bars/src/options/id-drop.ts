// A box that takes a spell or an item dragged onto it (from the spellbook, the bags, a bar) or shift-clicked into it while it
// has the focus (the chat's InsertLink, hooked): it gets the ID its owner wants of it. While something is held on
// the cursor, the boxes that would take it light up, as the action bars do. A button dragged off a bar goes back to its slot
// once a box has its ID: the game takes it out of the bar as it is picked up.
import { findItemUseSpell } from "@wowkit/wow";

/** A spell's ID in a link ("|Hspell:6343:0|h[Thunder Clap]|h"), and an item's ("|Hitem:8008::::|h[Mana Ruby]|h"). */
export const SPELL_LINK_PATTERN = "|Hspell:(%d+)";
export const ITEM_LINK_PATTERN = "|Hitem:(%d+)";
const ID_FORMAT = "%d";
/** The light on a box that would take what is held: the action buttons' highlight, in gold. */
const LIGHT_FILE = "Interface\\Buttons\\ButtonHilight-Square";
const LIGHT_COLOR = [1, 0.82, 0, 0.8] as const;

/** What was dragged or linked: a spell, or an item. */
export interface HeldThing {
    spellId?: number;
    itemId?: number;
}

/** What the cursor holds: a spell or an item; anything else (a macro, a mount), nothing. */
function readCursor(): HeldThing | undefined {
    const [cursorType, itemId, , spellId] = (GetCursorInfo as unknown as () => LuaMultiReturn<[string?, number?, string?, number?]>)();
    if (cursorType === "spell" && spellId !== undefined) return { spellId };
    if (cursorType === "item" && itemId !== undefined) return { itemId };
    return undefined;
}

type Write = (this: void, held: HeldThing) => string | undefined;

/** The boxes that take what is dropped on them, each with what it makes of it and its light. */
const takers: { box: EditBox; write: Write; light: Texture }[] = [];
/** Hears the cursor change for all of them: made with the first. */
let watcher: Frame | undefined;
/** The action slot what the cursor holds was dragged from, and what it was; none once the cursor is let go. */
let picked: { slot: number; held: HeldThing } | undefined;

/** Notes the slot of a button dragged off a bar (the bars, Blizzard's or another addon's, pick it up with PickupAction). */
function trackPickedAction(): void {
    hooksecurefunc("PickupAction", (slot: number) => {
        const held = readCursor();
        picked = held !== undefined ? { slot, held } : undefined;
    });
    // Emptied at once (an addon clearing a slot picks it up and lets go): the slot was meant to stay empty
    hooksecurefunc("ClearCursor", () => {
        picked = undefined;
    });
}

/** Is it the same spell or item? */
function isSameThing(held: HeldThing | undefined, other: HeldThing): boolean {
    return held !== undefined && held.spellId === other.spellId && held.itemId === other.itemId;
}

/** Lets go of what was dropped on a box: a button dragged off a bar goes back to its emptied slot, anything else is let go. */
function releaseCursor(held: HeldThing): void {
    const from = picked;
    picked = undefined;
    const canPutBack = from !== undefined && isSameThing(held, from.held) && GetActionInfo(from.slot)[0] === undefined;
    if (canPutBack && !InCombatLockdown()) PlaceAction(from.slot);
    else ClearCursor();
}

/** Lights the shown boxes that would take what the cursor holds; none while it holds nothing they take. */
function showTakerLights(): void {
    const held = readCursor();
    for (const taker of takers) taker.light.SetShown(held !== undefined && taker.box.IsVisible() && taker.write(held) !== undefined);
}

/** The box's light, off; it lights while the cursor holds what the box takes. */
function addTakerLight(box: EditBox, write: Write): void {
    const light = box.CreateTexture(undefined, "OVERLAY");
    light.SetTexture(LIGHT_FILE);
    light.SetBlendMode("ADD");
    light.SetVertexColor(...LIGHT_COLOR);
    // Over the box's left edge too (the template draws it out of the box)
    light.SetPoint("TOPLEFT", box, "TOPLEFT", -6, 2);
    light.SetPoint("BOTTOMRIGHT", box, "BOTTOMRIGHT", 2, -2);
    light.Hide();
    takers.push({ box, write, light });
    if (watcher !== undefined) return;
    watcher = CreateFrame("Frame");
    watcher.RegisterEvent("CURSOR_CHANGED");
    watcher.SetScript("OnEvent", () => {
        // Let go, or swapped for another button: what is held now is not the one from that slot
        if (picked !== undefined && !isSameThing(readCursor(), picked.held)) picked = undefined;
        showTakerLights();
    });
    trackPickedAction();
}

/** The spell or the item of a link. */
export function readLink(link: string): HeldThing | undefined {
    const [itemId] = string.match(link, ITEM_LINK_PATTERN);
    if (itemId !== undefined) return { itemId: tonumber(itemId) };
    const [spellId] = string.match(link, SPELL_LINK_PATTERN);
    return spellId !== undefined ? { spellId: tonumber(spellId) } : undefined;
}

/** A spell's ID as a box takes it; an item gives none. */
export function writeSpellId(held: HeldThing): string | undefined {
    return held.spellId !== undefined ? string.format(ID_FORMAT, held.spellId) : undefined;
}

/**
 * What the table's add row takes of it for the type picked: an item's ID for the low stock, an item's Use spell for a weapon
 * buff, a spell's ID for the others; for a proc row (the rules on) an item's ID too (its owner keeps that the number is
 * the item's: a number is a spell's first, and the game draws no link in a box).
 */
export function writeAddRowId(held: HeldThing, reminderType: string, isProcRow: boolean): string | undefined {
    if (held.itemId === undefined) return reminderType === "lowStock" ? undefined : writeSpellId(held);
    if (isProcRow || reminderType === "lowStock") return string.format(ID_FORMAT, held.itemId);
    const useSpell = reminderType === "weaponBuff" ? findItemUseSpell(held.itemId) : undefined;
    return useSpell !== undefined ? string.format(ID_FORMAT, useSpell) : undefined;
}

/**
 * The box takes what is dropped on it, or linked while it has the focus, as write makes it (undefined: not taken); then
 * onTaken, told what it was.
 */
export function connectIdDrop(box: EditBox, write: Write, onTaken?: (this: void, held: HeldThing) => void): void {
    const take = (held: HeldThing | undefined, isDropped: boolean) => {
        const text = held !== undefined ? write(held) : undefined;
        if (text === undefined) return;
        if (isDropped) {
            releaseCursor(held!);
            showTakerLights();
        }
        box.SetText(text);
        onTaken?.(held!);
    };
    addTakerLight(box, write);
    box.SetScript("OnReceiveDrag", () => take(readCursor(), true));
    // A click with something held lets go of it there too
    box.SetScript("OnMouseUp", () => take(readCursor(), true));
    if (ChatFrameUtil?.InsertLink === undefined) return;
    hooksecurefunc(ChatFrameUtil, "InsertLink", (link: string) => {
        if (box.HasFocus()) take(readLink(link), false);
    });
}

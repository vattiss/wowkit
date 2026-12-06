// A box that takes a spell or an item dragged onto it (from the spellbook, the bags, a bar) or shift-clicked into it while it
// has the focus (the chat's InsertLink, hooked): it gets the ID or the link its owner wants of it. While something is held on
// the cursor, the boxes that would take it light up, as the action bars do.
import { findItemUseSpell } from "@wowkit/wow";

/** A spell's ID in a link ("|Hspell:6343:0|h[Thunder Clap]|h"), and an item's ("|Hitem:8008::::|h[Mana Ruby]|h"). */
export const SPELL_LINK_PATTERN = "|Hspell:(%d+)";
export const ITEM_LINK_PATTERN = "|Hitem:(%d+)";
const ID_FORMAT = "%d";
/** The light on a box that would take what is held: the action buttons' highlight, in gold. */
const LIGHT_FILE = "Interface\\Buttons\\ButtonHilight-Square";
const LIGHT_COLOR = [1, 0.82, 0, 0.8] as const;

/** What was dragged or linked: a spell, or an item with its link. */
export interface HeldThing {
    spellId?: number;
    itemId?: number;
    itemLink?: string;
}

/** What the cursor holds: a spell or an item; anything else (a macro, a mount), nothing. */
function readCursor(): HeldThing | undefined {
    const [cursorType, itemId, itemLink, spellId] = (
        GetCursorInfo as unknown as () => LuaMultiReturn<[string?, number?, string?, number?]>
    )();
    if (cursorType === "spell" && spellId !== undefined) return { spellId };
    if (cursorType === "item" && itemId !== undefined) return { itemId, itemLink };
    return undefined;
}

type Write = (this: void, held: HeldThing) => string | undefined;

/** The boxes that take what is dropped on them, each with what it makes of it and its light. */
const takers: { box: EditBox; write: Write; light: Texture }[] = [];
/** Hears the cursor change for all of them: made with the first. */
let watcher: Frame | undefined;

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
    watcher.SetScript("OnEvent", () => showTakerLights());
}

/** The spell or the item of a link. */
export function readLink(link: string): HeldThing | undefined {
    const [itemId] = string.match(link, ITEM_LINK_PATTERN);
    if (itemId !== undefined) return { itemId: tonumber(itemId), itemLink: link };
    const [spellId] = string.match(link, SPELL_LINK_PATTERN);
    return spellId !== undefined ? { spellId: tonumber(spellId) } : undefined;
}

/** A spell's ID as a box takes it; an item gives none. */
export function writeSpellId(held: HeldThing): string | undefined {
    return held.spellId !== undefined ? string.format(ID_FORMAT, held.spellId) : undefined;
}

/**
 * What the table's add row takes of it for the type picked: an item's ID for the low stock, an item's Use spell for a weapon
 * buff, a spell's ID for the others; for a proc row (the rules on) an item goes by its link, as a number is a spell's first.
 */
export function writeAddRowId(held: HeldThing, reminderType: string, isProcRow: boolean): string | undefined {
    if (held.itemId === undefined) return reminderType === "lowStock" ? undefined : writeSpellId(held);
    if (isProcRow) return held.itemLink ?? string.format("|Hitem:%d|h", held.itemId);
    if (reminderType === "lowStock") return string.format(ID_FORMAT, held.itemId);
    const useSpell = reminderType === "weaponBuff" ? findItemUseSpell(held.itemId) : undefined;
    return useSpell !== undefined ? string.format(ID_FORMAT, useSpell) : undefined;
}

/** The box takes what is dropped on it, or linked while it has the focus, as write makes it (undefined: not taken); then onTaken. */
export function connectIdDrop(box: EditBox, write: Write, onTaken?: (this: void) => void): void {
    const take = (held: HeldThing | undefined, isDropped: boolean) => {
        const text = held !== undefined ? write(held) : undefined;
        if (text === undefined) return;
        if (isDropped) {
            ClearCursor();
            showTakerLights();
        }
        box.SetText(text);
        onTaken?.();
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

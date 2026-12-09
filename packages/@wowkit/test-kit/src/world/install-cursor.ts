// What the player drags (a spell from the spellbook, an item from the bags) and shift-clicks (the chat's InsertLink, which
// an addon hooks with hooksecurefunc), as the game gives them; where the mouse is, and whether Shift or Ctrl is held.
import { defineGlobals, defineValues, readGlobal } from "./define";
import type { ClientState } from "./client-state";

type Hook = (this: void, ...args: unknown[]) => unknown;

/** Runs the hook after the function of this name (in the table, else a global), as the game's hooksecurefunc does. */
function hookAfter(...args: unknown[]): void {
    const [table, name, hook] = (args.length === 2 ? [_G, args[0], args[1]] : args) as [Record<string, Hook>, string, Hook];
    const original = table[name];
    table[name] = (...called: unknown[]) => {
        const result = original?.(...called);
        hook(...called);
        return result;
    };
}

export function installCursor(state: ClientState): void {
    defineGlobals({
        // A spell: its type, its place in the spellbook, the book, its ID; an item: its type, ID and link
        GetCursorInfo: (() => {
            const held = state.cursor;
            if (held === undefined) return $multi();
            if (held.type === "spell") return $multi("spell", 1, "spell", held.spellId);
            return $multi("item", held.itemId, held.link ?? string.format("|cffffffff|Hitem:%d::::|h[item]|h|r", held.itemId));
        }) as unknown as typeof GetCursorInfo,
        ClearCursor: () => {
            state.cursor = undefined;
        },
        hooksecurefunc: hookAfter as unknown as typeof hooksecurefunc,
        GetCursorPosition: (() =>
            $multi(state.cursorPosition?.x ?? 0, state.cursorPosition?.y ?? 0)) as unknown as typeof GetCursorPosition,
        IsShiftKeyDown: () => state.isShiftDown === true,
        IsControlKeyDown: () => state.isControlDown === true,
    });
    // The chat's own handling of a shift-click: an addon only hooks it
    defineValues({ ChatFrameUtil: { InsertLink: (_link: string) => false } });
}

/** A shift-click on a spell or an item: the game hands its link to the chat (and to whoever hooked it). */
export function insertLink(link: string): void {
    const util = readGlobal("ChatFrameUtil") as { InsertLink: (this: void, link: string) => boolean };
    util.InsertLink(link);
}

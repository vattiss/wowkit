// The built-in rows new since a player's config was made (NEW_ROW_IDS): on from the start for a new player; for one with a
// config (saved by an older build, imported, or a profile copied), switched off and offered on the Suggested card, so nothing
// glows that didn't. Each new row is looked at once, by the first character of its class (a profile may serve several).
import { NEW_ROW_IDS } from "./proc-rows.constants";
import type { ProcRow, SavedProcRows } from "./proc-rows.interface";

/** The rows as they are to be saved, and the switches of the rows offered, to switch off. */
export interface OfferedRows {
    saved: SavedProcRows;
    switchesOff: string[];
}

/** The class's new rows not looked at yet, on or offered; none when every one was looked at already. */
export function decideNewRows(
    saved: SavedProcRows,
    classRows: ProcRow[],
    isNewPlayer: boolean,
    findSwitchKey: (this: void, row: ProcRow) => string,
): OfferedRows | undefined {
    const pending = classRows.filter((row) => NEW_ROW_IDS.includes(row.id) && saved.newRows?.[row.id] === undefined);
    if (pending.length === 0) return undefined;
    const newRows = { ...(saved.newRows ?? {}) };
    const switchesOff: string[] = [];
    for (const row of pending) {
        newRows[row.id] = isNewPlayer ? "done" : "offered";
        if (!isNewPlayer) switchesOff.push(findSwitchKey(row));
    }
    return { saved: { ...saved, newRows }, switchesOff };
}

/** The rows of the class on the Suggested card: offered, and still switched off. */
export function listOfferedRows(saved: SavedProcRows, rows: ProcRow[], isSwitchedOff: (this: void, row: ProcRow) => boolean): ProcRow[] {
    return rows.filter((row) => saved.newRows?.[row.id] === "offered" && isSwitchedOff(row));
}

// The Spell ID box of a row of the table (the Advanced view): the ID the addon uses for a spell of the lists or an added one,
// to fix it. A spell dragged onto it or shift-clicked into it is taken at once (the row then shows it); while an ID is typed,
// a tip over the box says which spell it is (no room beside it). A rank's or an item's ID cannot be changed.
import type { AddedSpellsService } from "../glows/added-spells.service";
import type { StyleRow } from "./style-rows.service";
import { connectIdDrop, writeSpellId } from "./id-drop";
import type { IdPreview } from "./id-preview";

const ID_FORMAT = "%d";

export class RowIdBox {
    constructor(
        private readonly addedSpells: AddedSpellsService,
        private readonly preview: IdPreview,
        /** Gives the row's spell this ID, or says why not. */
        private readonly changeId: (this: void, row: StyleRow, spellId: number) => void,
    ) {}

    /** The box (made by the table); `getRow` tells which row it shows now (the rows are reused). */
    connect(box: EditBox, getRow: (this: void) => StyleRow | undefined): EditBox {
        const restore = () => {
            const row = getRow();
            const id = row !== undefined ? this.getShownId(row) : undefined;
            box.SetText(id !== undefined ? string.format(ID_FORMAT, id) : "");
        };
        const apply = () => {
            this.hideTip(box);
            const row = getRow();
            const spellId = tonumber(box.GetText());
            if (row !== undefined && this.isIdEditable(row) && spellId !== undefined && spellId !== this.getShownId(row)) {
                this.changeId(row, spellId);
            }
            restore();
        };
        box.SetScript("OnEnterPressed", () => box.ClearFocus());
        box.SetScript("OnEditFocusLost", apply);
        box.SetScript("OnEscapePressed", () => {
            this.hideTip(box);
            restore();
            box.ClearFocus();
        });
        box.HookScript("OnTextChanged", (_box, isTyped) => {
            if (isTyped === true) this.showTip(box);
        });
        const write = (held: Parameters<typeof writeSpellId>[0]) => {
            const row = getRow();
            return row !== undefined && this.isIdEditable(row) ? writeSpellId(held) : undefined;
        };
        connectIdDrop(box, write, apply);
        return box;
    }

    /** Shows the ID of a spell's row (a type's row has none); grayed where it cannot be changed (the ranks). */
    fill(box: EditBox, row: StyleRow): void {
        box.SetShown(row.spellId !== undefined);
        const id = this.getShownId(row);
        if (id !== undefined) box.SetText(string.format(ID_FORMAT, id));
        const isEditable = this.isIdEditable(row);
        box.SetEnabled(isEditable);
        const shade = isEditable ? 1 : 0.5;
        box.SetTextColor(shade, shade, shade);
    }

    /** The tip over the box: which spell the ID typed is, or that there is none; none while it is empty. */
    private showTip(box: EditBox): void {
        const text = strtrim(box.GetText() ?? "");
        if (text === "") return this.hideTip(box);
        GameTooltip.SetOwner(box, "ANCHOR_TOP");
        GameTooltip.SetText(this.preview.describeLine(text), 1, 1, 1, 1, true);
        GameTooltip.Show();
    }

    /** The tip over the box, only while it is its own (another frame may show the tooltip by then). */
    private hideTip(box: EditBox): void {
        if (GameTooltip.IsOwned(box)) GameTooltip.Hide();
    }

    /** A spell of the lists can be given another ID, and an added spell; a rank is the ID on the bar. */
    private isIdEditable(row: StyleRow): boolean {
        return row.itemId === undefined && (row.listId !== undefined || row.isAdded === true || row.sharesIdOf !== undefined);
    }

    /** The ID a row shows: its item's, the one of the spell it shares its ID with, else its spell's. */
    private getShownId(row: StyleRow): number | undefined {
        return row.itemId ?? (row.sharesIdOf !== undefined ? this.addedSpells.getEffectiveId(row.sharesIdOf) : row.spellId);
    }
}

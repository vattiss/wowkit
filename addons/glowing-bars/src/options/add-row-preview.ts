// What the table's add row would add, shown right of Add as it is typed or dropped in (see id-preview): read as Add reads
// it, for the type picked.
import { isKnownItem } from "@wowkit/wow";
import { IdPreview, type PreviewLook } from "./id-preview";
import type { ProcAdd } from "./proc-add";
import type { TextKey } from "../locale/texts.constants";

export class AddRowPreview extends IdPreview {
    /** How the box is read: the type picked, and the proc rows' way while the row adds one. */
    private reminderType = "";
    private procAdd: ProcAdd | undefined;

    /** It shows at x, read for the type picked (by the proc rows' way, when given). */
    show(reminderType: string, procAdd: ProcAdd | undefined, x: number): void {
        this.reminderType = reminderType;
        this.procAdd = procAdd;
        this.setPosition(x);
        this.refresh();
    }

    /** Read as Add reads it: a proc row's spell or item, an item's ID for the low stock, a spell's ID for the others. */
    protected override findLook(text: string): PreviewLook {
        if (this.procAdd !== undefined) {
            const target = this.procAdd.findTarget(text);
            if (target === undefined) return this.describeMissing("PREVIEW_NOT_FOUND");
            // Either could be added here: it says which
            if (target.itemId === undefined) return this.addType(this.readSpell(target.spellId), "PREVIEW_IS_SPELL");
            return this.addType(this.readItem(target.itemId), "PREVIEW_IS_ITEM");
        }
        const id = tonumber(text);
        if (this.reminderType === "lowStock")
            return id !== undefined && isKnownItem(id) ? this.readItem(id) : this.describeMissing("PREVIEW_NO_ITEM");
        return id !== undefined ? this.readSpell(id) : this.describeMissing("PREVIEW_NO_SPELL");
    }

    /** Its name, and after it whether it is a spell or an item. */
    private addType(look: PreviewLook, text: TextKey): PreviewLook {
        return { ...look, text: string.format(this.locale.getText(text), look.text) };
    }
}

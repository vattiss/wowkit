// The add row of the Procs tab while the proc rules are on (beta): a Name box beside the ID, and an ID box that also takes a
// spell's or an item's name or link (a spell or an item dropped on it or shift-clicked: see id-drop). A number is a spell's
// ID where a spell has it, else an item's; but the number of an item dropped or shift-clicked in is the item's, until the box
// is typed in. Adding makes a row of the player's,
// saved in the proc rows only, and opens its rules window on the starting points. Off, the add row is as it was.
import { findItemByName, getItemButtonKey, isKnownItem, type SpellsService } from "@wowkit/wow";
import type { AddonLocale } from "../locale/locale.interface";
import type { ProcRulesService } from "../glows/proc-rules.service";
import type { ProcRowsEdits } from "../glows/proc-rows-edits";
import type { ProcRowWindow } from "./proc-row-window";
import { ITEM_LINK_PATTERN, SPELL_LINK_PATTERN, type HeldThing } from "./id-drop";

const NAME_WIDTH = 110;
/** The Name word before its box. */
const NAME_LABEL_WIDTH = 44;
/** What the ID box takes: an ID, or a link or name for a proc row. */
const ID_LETTERS = 7;
const LINK_LETTERS = 255;

/** What a row is added for: a spell, or an item (its button key, and the item). */
export interface AddTarget {
    spellId: number;
    itemId?: number;
}
/** A spell's name, its rank in brackets after it taken off ("Thunder Clap (Rank 2)"). */
const RANKED_NAME_PATTERN = "^(.-)%s*%(.*%)$";

export class ProcAdd {
    private nameLabel: FontString | undefined;
    private nameBox: EditBox | undefined;
    private idBox: EditBox | undefined;
    /** The add row the Name box is in. */
    private row: Frame | undefined;
    /** An item dropped or shift-clicked in: the number it left in the ID box. */
    private droppedItem: { text: string; itemId: number } | undefined;

    constructor(
        private readonly locale: AddonLocale,
        private readonly spells: SpellsService,
        private readonly procRules: ProcRulesService,
        private readonly edits: ProcRowsEdits,
        private readonly window: ProcRowWindow,
    ) {}

    /** Is it the add row's way for the type picked: a proc, while the rules are on? */
    isUsed(reminderType: string): boolean {
        return this.procRules.isOn() && reminderType === "proc";
    }

    /** The X of a proc the player added by its ID, the rules on or off: the row made of it goes too (see removeAddedProc). */
    removeAddedProc(spellId: number): void {
        this.edits.removeAddedProc(spellId);
    }

    /** The Name box goes into the add row (placed by show); the ID box takes names and links from now on. */
    attach(frame: Frame, idBox: EditBox): void {
        this.idBox = idBox;
        this.row = frame;
        const label = frame.CreateFontString(undefined, "OVERLAY", "GameFontHighlightSmall");
        label.SetText(this.locale.getText("RULES_NAME"));
        const box = CreateFrame("EditBox", undefined, frame, "InputBoxTemplate");
        box.SetSize(NAME_WIDTH, 20);
        box.SetAutoFocus(false);
        box.SetMaxLetters(40);
        box.SetScript("OnEnterPressed", () => box.ClearFocus());
        idBox.HookScript("OnTextChanged", (_box, isTyped) => {
            if (isTyped === true) this.droppedItem = undefined;
        });
        this.nameLabel = label;
        this.nameBox = box;
    }

    /**
     * The Name box shows at x, and the ID box takes more than digits, while the add row adds a proc row. How much of the row
     * it takes (none while hidden).
     */
    show(reminderType: string, x: number): number {
        const isUsed = this.isUsed(reminderType);
        this.nameLabel?.SetShown(isUsed);
        this.nameBox?.SetShown(isUsed);
        this.idBox?.SetNumeric(!isUsed);
        this.idBox?.SetMaxLetters(isUsed ? LINK_LETTERS : ID_LETTERS);
        const parent = this.row;
        if (!isUsed || parent === undefined) return 0;
        this.nameLabel?.ClearAllPoints();
        this.nameLabel?.SetPoint("LEFT", parent, "LEFT", x, 0);
        this.nameBox?.ClearAllPoints();
        this.nameBox?.SetPoint("LEFT", parent, "LEFT", x + NAME_LABEL_WIDTH, 0);
        return NAME_LABEL_WIDTH + NAME_WIDTH + 14;
    }

    /** The Name typed and the item dropped go, with the ID box the table empties (on another tab). */
    clear(): void {
        this.nameBox?.SetText("");
        this.droppedItem = undefined;
    }

    /** What was dropped or shift-clicked into the ID box: the number an item left there is the item's. */
    takeHeld(held: HeldThing): void {
        const text = strtrim(this.idBox?.GetText() ?? "");
        // Only where it left the item's own ID (a weapon buff takes its Use spell's)
        this.droppedItem = held.itemId !== undefined && tonumber(text) === held.itemId ? { text, itemId: held.itemId } : undefined;
    }

    /** Adds the row of what was typed and opens its window; else what is wrong, for the table to say. */
    add(text: string): string | undefined {
        const target = this.findTarget(strtrim(text));
        if (target === undefined) return string.format(this.locale.getText("MSG_UNKNOWN_SPELL_NAME"), text);
        const typed = strtrim(this.nameBox?.GetText() ?? "");
        const rowId = this.edits.addOwnRow(target.spellId, typed !== "" ? typed : undefined, target.itemId);
        if (rowId === undefined) return this.locale.getText("MSG_ROW_NAME_TAKEN");
        this.nameBox?.SetText("");
        this.window.open(rowId);
        return undefined;
    }

    /** The spell or the item of an ID, a link or a name (a spell the player's, any rank); none the game knows of. */
    findTarget(text: string): AddTarget | undefined {
        if (this.droppedItem?.text === text) return this.findItem(this.droppedItem.itemId);
        const [itemLinked] = string.match(text, ITEM_LINK_PATTERN);
        if (itemLinked !== undefined) return this.findItem(tonumber(itemLinked));
        const [linked] = string.match(text, SPELL_LINK_PATTERN);
        const typed = tonumber(linked ?? text);
        if (typed !== undefined) {
            if (this.spells.getSpellName(typed) !== undefined) return { spellId: typed };
            return linked === undefined ? this.findItem(typed) : undefined;
        }
        const [unranked] = string.match(text, RANKED_NAME_PATTERN);
        const spellId = this.spells.resolveFromName(unranked ?? text);
        return spellId !== undefined ? { spellId } : this.findItem(findItemByName(text));
    }

    private findItem(itemId: number | undefined): AddTarget | undefined {
        return itemId !== undefined && isKnownItem(itemId) ? { spellId: getItemButtonKey(itemId), itemId } : undefined;
    }
}

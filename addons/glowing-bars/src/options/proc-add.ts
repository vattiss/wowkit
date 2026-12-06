// The add row of the Procs tab while the proc rules are on (beta): a Name box beside the ID, and an ID box that also takes a
// spell's or an item's name, a shift-clicked link (the chat's InsertLink, hooked) or a spell or an item dropped from the
// spellbook or the bags. A number is a spell's ID where a spell has it, else an item's. Adding makes a row of the player's,
// saved in the proc rows only, and opens its rules window on the starting points. Off, the add row is as it was.
import { findItemByName, getItemButtonKey, isKnownItem, type SpellsService } from "@wowkit/wow";
import type { AddonLocale } from "../locale/locale.interface";
import type { ProcRulesService } from "../glows/proc-rules.service";
import type { ProcRowsEdits } from "../glows/proc-rows-edits";
import type { ProcRowWindow } from "./proc-row-window";

const NAME_WIDTH = 110;
/** What the ID box takes: an ID, or a link or name for a proc row. */
const ID_LETTERS = 7;
const LINK_LETTERS = 255;
/** A spell's ID in a link ("|Hspell:6343:0|h[Thunder Clap]|h"), and an item's ("|Hitem:8008::::|h[Mana Ruby]|h"). */
const LINK_PATTERN = "|Hspell:(%d+)";
const ITEM_LINK_PATTERN = "|Hitem:(%d+)";

/** What a row is added for: a spell, or an item (its button key, and the item). */
interface AddTarget {
    spellId: number;
    itemId?: number;
}
/** A spell's name, its rank in brackets after it taken off ("Thunder Clap (Rank 2)"). */
const RANKED_NAME_PATTERN = "^(.-)%s*%(.*%)$";

export class ProcAdd {
    private nameLabel: FontString | undefined;
    private nameBox: EditBox | undefined;
    private idBox: EditBox | undefined;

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

    /** The Name box goes into the add row at x; the ID box takes names, links and drops from now on. */
    attach(frame: Frame, idBox: EditBox, x: number): void {
        this.idBox = idBox;
        const label = frame.CreateFontString(undefined, "OVERLAY", "GameFontHighlightSmall");
        label.SetPoint("LEFT", frame, "LEFT", x, 0);
        label.SetText(this.locale.getText("RULES_NAME"));
        const box = CreateFrame("EditBox", undefined, frame, "InputBoxTemplate");
        box.SetSize(NAME_WIDTH, 20);
        box.SetPoint("LEFT", label, "RIGHT", 8, 0);
        box.SetAutoFocus(false);
        box.SetMaxLetters(40);
        box.SetScript("OnEnterPressed", () => box.ClearFocus());
        this.nameLabel = label;
        this.nameBox = box;
        idBox.SetScript("OnReceiveDrag", () => this.takeDrop(idBox));
        idBox.SetScript("OnMouseUp", () => this.takeDrop(idBox));
        if (ChatFrameUtil?.InsertLink !== undefined) hooksecurefunc(ChatFrameUtil, "InsertLink", (link: string) => this.takeLink(link));
    }

    /** The Name box shows, and the ID box takes more than digits, while the add row adds a proc row. */
    show(reminderType: string): void {
        const isUsed = this.isUsed(reminderType);
        this.nameLabel?.SetShown(isUsed);
        this.nameBox?.SetShown(isUsed);
        this.idBox?.SetNumeric(!isUsed);
        this.idBox?.SetMaxLetters(isUsed ? LINK_LETTERS : ID_LETTERS);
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
    private findTarget(text: string): AddTarget | undefined {
        const [itemLinked] = string.match(text, ITEM_LINK_PATTERN);
        if (itemLinked !== undefined) return this.findItem(tonumber(itemLinked));
        const [linked] = string.match(text, LINK_PATTERN);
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

    /** A shift-click on a spell or an item while the ID box has the focus puts its link in it. */
    private takeLink(link: string): void {
        const isLink = string.match(link, LINK_PATTERN)[0] !== undefined || string.match(link, ITEM_LINK_PATTERN)[0] !== undefined;
        if (this.idBox?.HasFocus() === true && isLink) this.idBox.SetText(link);
    }

    /** A spell dropped on the ID box from the spellbook: its ID goes in; an item from the bags: its link (an ID could be a spell's). */
    private takeDrop(box: EditBox): void {
        const [cursorType, itemId, itemLink, spellId] = (
            GetCursorInfo as unknown as () => LuaMultiReturn<[string?, number?, string?, number?]>
        )();
        const text =
            cursorType === "spell" && spellId !== undefined
                ? string.format("%d", spellId)
                : cursorType === "item" && itemId !== undefined
                  ? (itemLink ?? string.format("|Hitem:%d|h", itemId))
                  : undefined;
        if (text === undefined) return;
        ClearCursor();
        box.SetText(text);
    }
}

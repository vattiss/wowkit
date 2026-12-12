// The parts of the table of looks that change which spells there are: the Spell ID box of a cooldown or proc row (to fix
// the ID the addon uses for it), and the row at the end that adds a spell by its ID. Like the table, it may call the game.
import { connectChoiceMenu } from "@wowkit/ui";
import { type NoticeService, type Rgb, type SpellsService, isSameName } from "@wowkit/wow";
import type { AddedSpellsService } from "../glows/added-spells.service";
import type { EnabledService } from "../settings/enabled.service";
import type { AddonLocale } from "../locale/locale.interface";
import type { TextKey } from "../locale/texts.constants";
import { ADDABLE_TYPES } from "../settings/settings.constants";
import { ADD_TIP_HEIGHT, ADD_TIP_WIDTH, COLUMN, ROW_HEIGHT, TABLE_WIDTH, findCenteredX } from "./style-table.constants";
import { TYPE_TEXTS, type StyleRow, type StyleRowsService } from "./style-rows.service";
import type { StyleService } from "../settings/style.service";
import { findReagentRowEntry } from "../reagents/reagents.service";
import type { BelowLimitsService } from "../reminders/below-limits.service";
import type { AddableType, AddonSettingsService } from "../settings/settings.interface";
import { readMessagePlace } from "../settings/message-place";
import { formatBefore, hasBefore, parseBefore } from "./before-time";
import type { ProcAdd } from "./proc-add";
import { AddRowPreview } from "./add-row-preview";
import { IdPreview } from "./id-preview";
import { RowIdBox } from "./row-id-box";
import { connectIdDrop, writeAddRowId } from "./id-drop";

/** How faded the spell rows of a type that is switched off are. */
const TYPE_OFF_ALPHA = 0.4;
/** How faded the name and icon of a spell the character has not learned (yet) are: listed all the same, to set its look before. */
const NOT_LEARNED_ALPHA = 0.5;

/** What was typed is wrong: nothing was done, or something else than was asked. */
const ERROR_COLOR: Rgb = [1, 0.25, 0.2];

/** What each type takes, said under the add row as it is picked: what belongs there, and which ID to enter. */
const ADD_TIPS: { [reminderType in AddableType]: TextKey } = {
    readyCooldown: "TIP_ADD_READY_COOLDOWN",
    utilityCooldown: "TIP_ADD_UTILITY_COOLDOWN",
    proc: "TIP_ADD_PROC",
    missingBuff: "TIP_ADD_MISSING_BUFF",
    weaponBuff: "TIP_ADD_WEAPON_BUFF",
    lowReagent: "TIP_ADD_LOW_REAGENT",
    lowStock: "TIP_ADD_LOW_STOCK",
    missingSeal: "TIP_ADD_MISSING_SEAL",
    missingTracking: "TIP_ADD_MISSING_TRACKING",
    missingDebuff: "TIP_ADD_MISSING_DEBUFF",
};

/** The add row's ID box with the gap after it, and its type button. */
const ID_ROOM = 110;
const TYPE_WIDTH = 136;
const ADD_WIDTH = 80;

export class StyleEditsService {
    /** The types the add row offers (the tab's), and the one picked. */
    private addTypes: AddableType[] = ADDABLE_TYPES;
    private chosenType: AddableType = ADDABLE_TYPES[0]!;
    /** The add row's type button says the type picked. */
    private showChosenType: (this: void) => void = () => undefined;
    /** The add row's way for a proc while the proc rules are on (beta): a row of the player's, with a name. */
    private procAdd: ProcAdd | undefined;
    /** The header over the add row, drawn this time: it says which ID the type picked takes. */
    private addHeader: FontString | undefined;
    /** What the add row would add, beside Add. */
    private readonly preview: AddRowPreview;
    /** The add row's ID box, once the row is made. */
    private addBox: EditBox | undefined;
    /** The table's tab drawn last. */
    private drawnTab: string | undefined;
    private readonly idBoxes: RowIdBox;

    constructor(
        private readonly locale: AddonLocale,
        private readonly addedSpells: AddedSpellsService,
        /** The table's own block of the shared notice: the tick clearing its lines must not take these with them. */
        private readonly notice: NoticeService,
        private readonly switches: EnabledService,
        private readonly rows: StyleRowsService,
        private readonly styles: StyleService,
        private readonly limits: BelowLimitsService,
        spells: SpellsService,
        private readonly settings: AddonSettingsService,
    ) {
        this.preview = new AddRowPreview(locale, spells);
        this.idBoxes = new RowIdBox(addedSpells, new IdPreview(locale, spells), (row, spellId) => this.changeId(row, spellId));
    }

    /** The Enabled box of a row: it switches the type (on a type's row) or the spell; its tooltip says which. */
    connectEnabled(box: CheckButton, getRow: (this: void) => StyleRow | undefined): void {
        box.SetPoint("LEFT", box.GetParent() as Frame, "LEFT", findCenteredX(COLUMN.enabled, 24), 0);
        box.SetSize(24, 24);
        box.SetScript("OnClick", () => {
            const row = getRow();
            if (row !== undefined) this.switches.setEnabled(row, box.GetChecked());
        });
    }

    /** The X of a spell the player added: it takes it out (a proc with its row); on a proc row of the player's, deleteProcRow. */
    connectRemove(button: Button, getRow: (this: void) => StyleRow | undefined, deleteProcRow: (this: void, row: StyleRow) => void): void {
        button.SetSize(22, 22);
        button.SetPoint("LEFT", button.GetParent() as Frame, "LEFT", COLUMN.actions.x + 50, 0);
        button.SetText("X");
        button.SetScript("OnClick", () => {
            const row = getRow();
            if (row !== undefined && row.isAdded !== true) return deleteProcRow(row);
            if (row?.reminderType === "proc" && row.spellId !== undefined && this.procAdd !== undefined)
                return this.procAdd.removeAddedProc(row.spellId);
            const id = row?.itemId ?? row?.spellId;
            if (id !== undefined) this.addedSpells.removeAdded(id, row?.reminderType as AddableType);
        });
    }

    /**
     * Shows whether the row is on, and fades the spell rows of a type that is off (they will not glow), and the name and
     * icon (nameParts) of a spell not learned yet (what the character has stands out).
     */
    fillEnabled(box: CheckButton, frame: Frame, row: StyleRow, nameParts: Region[]): void {
        box.Show();
        box.SetChecked(this.switches.isEnabled(row));
        const isTypeOff = row.spellId !== undefined && !this.switches.isTypeEnabled(row.reminderType);
        frame.SetAlpha(isTypeOff ? TYPE_OFF_ALPHA : 1);
        for (const part of nameParts) part.SetAlpha(row.isLearned === false ? NOT_LEARNED_ALPHA : 1);
    }

    /** The Spell ID box of a row (see RowIdBox); `getRow` tells which row it shows now (the rows are reused). */
    createIdBox(frame: Frame, getRow: (this: void) => StyleRow | undefined): EditBox {
        return this.idBoxes.connect(this.createNumberBox(frame, findCenteredX(COLUMN.id, 58), 58, 7), getRow);
    }

    fillIdBox(box: EditBox, row: StyleRow): void {
        this.idBoxes.fill(box, row);
    }

    /**
     * The box of the Below column: a type with a limit keeps a number there, one that runs out (a buff, a weapon buff, a
     * seal) its Before (15s, 30m, 1h). A click out of it keeps what it says; what is no number or time takes back the old one.
     */
    createBelowBox(frame: Frame, getRow: (this: void) => StyleRow | undefined): EditBox {
        const box = this.createNumberBox(frame, findCenteredX(COLUMN.belowLimits, 44), 44, 5);
        // Under its header, centered as it is: a short number or time (20, 3s) in the middle of the box
        box.SetJustifyH("CENTER");
        box.SetScript("OnEnterPressed", () => box.ClearFocus());
        box.SetScript("OnEditFocusLost", () => {
            const row = getRow();
            if (row === undefined) return;
            const before = hasBefore(row.reminderType) ? parseBefore(box.GetText() ?? "") : undefined;
            if (before !== undefined) this.styles.changeStyle(row.reminderType, row.spellId, { before });
            const limit = tonumber(box.GetText());
            if (limit !== undefined && this.limits.hasLimit(row.reminderType)) {
                this.limits.setLimit(row.reminderType, this.findLimitEntry(row), limit);
            }
            this.fillBelowBox(box, row);
        });
        return box;
    }

    fillBelowBox(box: EditBox, row: StyleRow): void {
        const isBefore = hasBefore(row.reminderType);
        const hasLimit = this.limits.hasLimit(row.reminderType);
        box.SetShown(hasLimit || isBefore);
        // A time has letters (1h30m); a limit is a number alone
        box.SetNumeric(!isBefore);
        box.SetMaxLetters(isBefore ? 10 : 5);
        if (isBefore) box.SetText(formatBefore(this.styles.getStyle(row.reminderType, row.spellId).before ?? 0));
        else if (this.limits.hasLimit(row.reminderType))
            box.SetText(string.format("%d", this.limits.getLimit(row.reminderType, this.findLimitEntry(row))));
    }

    /** What the limit of a row is kept under: the item, or the reagent spell (its list ID, or its own if added); a type's row has none. */
    private findLimitEntry(row: StyleRow): string | undefined {
        if (row.spellId === undefined) return undefined;
        if (row.itemId !== undefined) return string.format("%d", row.itemId);
        return findReagentRowEntry(row.isAdded === true ? row.spellId : (row.listId ?? row.spellId));
    }

    /** Is this row the one being changed, or the row of the spell whose ID it shares? */
    private isSameSpellRow(row: StyleRow, except: StyleRow | undefined): boolean {
        if (except === undefined) return false;
        if (except.sharesIdOf !== undefined && row.listId === except.sharesIdOf) return true;
        return row.reminderType === except.reminderType && row.listId === except.listId && row.spellId === except.spellId;
    }

    /** The add row's proc rows (the proc rules, beta). */
    useProcAdd(procAdd: ProcAdd): void {
        this.procAdd = procAdd;
    }

    /** The add row offers these types (the ones of the tab shown, in the order of ADDABLE_TYPES); the first is picked anew. */
    useAddTypes(types: AddableType[]): void {
        this.addTypes = ADDABLE_TYPES.filter((reminderType) => types.includes(reminderType));
        if (!this.addTypes.includes(this.chosenType)) this.chosenType = this.addTypes[0] ?? ADDABLE_TYPES[0]!;
        this.showChosenType();
    }

    /**
     * The header over the add row this time, which says the ID the type picked takes; none before the table is drawn again
     * (its headers are used anew, the old one may head another list by then).
     */
    useAddHeader(header: FontString | undefined): void {
        this.addHeader = header;
        if (header !== undefined) this.showChosenType();
    }

    /** On a tab other than the one drawn last, the add row is emptied: what was put in it and not added belongs to the old tab. */
    clearAddRowOnNewTab(tab: string): void {
        if (tab === this.drawnTab) return;
        this.drawnTab = tab;
        this.addBox?.SetText("");
        this.addBox?.ClearFocus();
        this.procAdd?.clear();
        this.preview.refresh();
    }

    /** How much room the add row takes, with the tip under it. */
    getAddRowHeight(): number {
        return ROW_HEIGHT + ADD_TIP_HEIGHT;
    }

    /** The row at the end of the list: an ID, the type (a list, where the tab has more than one) or a proc row's Name, and Add (see fillAddRow). */
    createAddRow(content: Frame): Frame {
        const frame = CreateFrame("Frame", undefined, content);
        frame.SetSize(TABLE_WIDTH, ROW_HEIGHT);
        // Under the row, where it is seen without looking for it: it says what to enter
        const tip = frame.CreateFontString(undefined, "OVERLAY", "GameFontHighlightSmall");
        tip.SetPoint("TOPLEFT", frame, "TOPLEFT", COLUMN.name.x, -ROW_HEIGHT);
        tip.SetWidth(ADD_TIP_WIDTH);
        tip.SetJustifyH("LEFT");

        const box = this.createNumberBox(frame, COLUMN.name.x, 90, 7);
        this.addBox = box;
        // A spell or an item dragged onto it, or shift-clicked: the ID the type picked takes
        connectIdDrop(
            box,
            (held) => writeAddRowId(held, this.chosenType, this.procAdd?.isUsed(this.chosenType) === true),
            (held) => {
                this.procAdd?.takeHeld(held);
                this.preview.refresh();
            },
        );
        const typeButton = CreateFrame("Button", undefined, frame, "UIPanelButtonTemplate");
        typeButton.SetSize(TYPE_WIDTH, 24);
        typeButton.SetPoint("LEFT", frame, "LEFT", COLUMN.name.x + ID_ROOM, 0);
        const addButton = CreateFrame("Button", undefined, frame, "UIPanelButtonTemplate");
        addButton.SetSize(ADD_WIDTH, 24);
        addButton.SetText(this.locale.getText("BTN_ADD"));
        this.procAdd?.attach(frame, box);
        this.preview.attach(frame, box);
        const parts = { frame, tip, typeButton, addButton };
        this.showChosenType = () => this.fillAddRow(parts);
        connectChoiceMenu(typeButton, () =>
            this.addTypes.map((reminderType) => ({
                label: this.locale.getText(TYPE_TEXTS[reminderType]),
                isChosen: () => reminderType === this.chosenType,
                choose: () => {
                    this.chosenType = reminderType;
                    this.showChosenType();
                },
            })),
        );
        this.showChosenType();
        addButton.SetScript("OnClick", () => {
            if (this.procAdd?.isUsed(this.chosenType) === true) return this.addProcRow(box, this.procAdd);
            const spellId = tonumber(box.GetText());
            if (spellId !== undefined && this.addSpell(spellId, this.chosenType)) box.SetText("");
            box.ClearFocus();
        });
        return frame;
    }

    /**
     * The add row for the type picked: the type button only where the tab has more than one, the Name box of a proc row (the
     * rules on), Add after them. The header and the tip say what it takes: an item's ID for the low stock, a spell's for the
     * others, and for a proc row a spell or an item by its ID, name or link.
     */
    private fillAddRow(row: { frame: Frame; tip: FontString; typeButton: Button; addButton: Button }): void {
        const isProcRow = this.procAdd?.isUsed(this.chosenType) === true;
        const hasTypes = this.addTypes.length > 1;
        row.typeButton.SetText(this.locale.getText(TYPE_TEXTS[this.chosenType]));
        row.typeButton.SetShown(hasTypes);
        const nameX = COLUMN.name.x + ID_ROOM + (hasTypes ? TYPE_WIDTH + 16 : 0);
        const addX = nameX + (this.procAdd?.show(this.chosenType, nameX) ?? 0);
        row.addButton.ClearAllPoints();
        row.addButton.SetPoint("LEFT", row.frame, "LEFT", addX, 0);
        this.preview.show(this.chosenType, isProcRow ? this.procAdd : undefined, addX + ADD_WIDTH + 8);
        const tip = `${this.locale.getText(ADD_TIPS[this.chosenType])} ${this.locale.getText("TIP_ADD_IDS")}`;
        row.tip.SetText(isProcRow ? this.locale.getText("TIP_ADD_PROC_ROW") : tip);
        const header = isProcRow ? "HDR_ADD_PROC_ROW" : this.chosenType === "lowStock" ? "HDR_TABLE_ADD_ITEM" : "HDR_TABLE_ADD_SPELL";
        this.addHeader?.SetText(this.locale.getText(header));
    }

    /** Adds a row of the player's for a proc (beta), or says why not. */
    private addProcRow(box: EditBox, procAdd: ProcAdd): void {
        const problem = procAdd.add(box.GetText() ?? "");
        if (problem === undefined) box.SetText("");
        else this.showProblem(problem, ERROR_COLOR);
        box.ClearFocus();
    }

    /** Adds a spell or item as the type picked, or says why not (unknown ID, listed already, surely wrong type). */
    private addSpell(spellId: number, reminderType: AddableType): boolean {
        if (reminderType === "lowStock") {
            if (this.addedSpells.addItem(spellId)) return true;
            this.showProblem(string.format(this.locale.getText("MSG_UNKNOWN_ITEM"), spellId), ERROR_COLOR);
            return false;
        }
        if (!this.addedSpells.isKnownSpell(spellId)) {
            this.showUnknown(spellId);
            return false;
        }
        const name = this.styles.getSpellKey(spellId);
        if (this.isListedElsewhere(spellId)) {
            this.showProblem(string.format(this.locale.getText("MSG_ALREADY_LISTED"), name), ERROR_COLOR);
            return false;
        }
        const isWrongForFood = this.rows.isSharingName(spellId) && reminderType !== "missingBuff";
        const problem = isWrongForFood ? "MSG_FOOD_IS_BUFF" : this.addedSpells.findTypeProblem(spellId, reminderType);
        if (problem !== undefined) {
            this.showProblem(string.format(this.locale.getText(problem), name), ERROR_COLOR);
            return false;
        }
        this.addedSpells.addSpell(spellId, reminderType);
        return true;
    }

    /**
     * Is a spell of this name in the table already, on another row than `except`? A spell is listed once, so a second one
     * would take the place of the first. Every ranked spell has a row of its own (old ranks are found for all): the rank rows
     * do not count. Foods and drinks of one name are different ones: only their ID counts.
     */
    private isListedElsewhere(spellId: number, except?: StyleRow): boolean {
        const name = this.styles.getSpellKey(spellId);
        const isSharingName = this.rows.isSharingName(spellId);
        return this.rows
            .listSpellRows()
            .some(
                (row) =>
                    row.reminderType !== "oldRank" &&
                    row.spellId !== undefined &&
                    (isSharingName ? row.spellId === spellId : isSameName(this.styles.getSpellKey(row.spellId), name)) &&
                    !this.isSameSpellRow(row, except),
            );
    }

    private changeId(row: StyleRow, spellId: number): void {
        const name = this.addedSpells.isKnownSpell(spellId) ? this.styles.getSpellKey(spellId) : undefined;
        if (name !== undefined && this.isListedElsewhere(spellId, row)) {
            this.showProblem(string.format(this.locale.getText("MSG_ALREADY_LISTED"), name), ERROR_COLOR);
            return;
        }
        const listId = row.listId ?? row.sharesIdOf;
        const isChanged =
            row.isAdded === true
                ? row.spellId !== undefined && this.addedSpells.changeAdded(row.spellId, spellId)
                : listId !== undefined && this.addedSpells.changeOverride(listId, spellId);
        if (!isChanged) this.showUnknown(spellId);
    }

    private showUnknown(spellId: number): void {
        this.showProblem(string.format(this.locale.getText("MSG_UNKNOWN_SPELL"), spellId), ERROR_COLOR);
    }

    /** A problem with what was typed: a line at the top of the screen, like the messages of the reminders. */
    private showProblem(text: string, color: Rgb): void {
        const look = { shouldZoomIn: false, shouldZoomOut: false, isFadePulsing: false, isSizePulsing: false };
        this.notice.showNotice(this.styles.applyTextColor(color, text), { ...readMessagePlace(this.settings), ...look });
    }

    private createNumberBox(frame: Frame, x: number, width: number, maxLetters: number): EditBox {
        const box = CreateFrame("EditBox", undefined, frame, "InputBoxTemplate");
        box.SetSize(width, 20);
        // The input box draws its border a little to the left of where it starts
        box.SetPoint("LEFT", frame, "LEFT", x + 3, 0);
        box.SetAutoFocus(false);
        box.SetNumeric(true);
        box.SetMaxLetters(maxLetters);
        return box;
    }
}

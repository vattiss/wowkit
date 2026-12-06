// The rules window of a proc row, opened by its gear on the Procs tab: the row's name (a row of the player's), and its rule
// sets as a small table: what each says, its Enabled, its Log and a Note, and a bin far from Enabled (a deletion can be
// undone while the window shows the row). A click on a rule set opens the editor on it; Add a rule set opens it on a starting
// point. A built-in row the player changed goes back to the addon's with Defaults; a row of the player's is deleted by the
// X of the table's Actions column (see deleteRow).
import {
    connectChoiceMenu,
    connectEscape,
    createCloseButton,
    createFrameWithBorder,
    DefaultsQuestion,
    showInFront,
    type MessagesService,
} from "@wowkit/ui";
import type { AddonLocale } from "../locale/locale.interface";
import type { TextKey } from "../locale/texts.constants";
import type { ProcRowsEdits } from "../glows/proc-rows-edits";
import type { ProcRuleSet } from "../glows/proc-rows.interface";
import { describeRuleSet } from "./proc-rule-words";
import { findRuleSetNote, type NoteGame } from "./proc-row-notes";
import { AT, createSetLine, fillSetLine, LINE_HEIGHT, type LineActions, type SetLine } from "./proc-row-set-line";
import { isForItems, STARTING_POINTS } from "./proc-condition-choices";
import { ProcRuleEditor } from "./proc-rule-editor";
import type { EditorGame } from "./proc-condition-line";
import { describeRowSpell } from "../glows/proc-look-row";

const WINDOW_NAME = "GlowingBarsProcRow";
const WIDTH = 720;
/** Its first level, above the table's; a click in the table brings that forward, so each opening brings it to the front (showInFront). */
const WINDOW_LEVEL = 500;
/** Where the rule sets start, under the name and the headers; the buttons take the bottom. */
const LINES_TOP = 100;
const BOTTOM_HEIGHT = 56;
const BUTTON_WIDTH = 100;
/** The starting points an empty row lists, two a line, under its words. */
const START_WIDTH = 220;
const START_COLUMNS = 2;

interface WindowParts {
    window: Frame;
    title: FontString;
    nameLabel: FontString;
    nameBox: EditBox;
    none: FontString;
    starts: Button[];
    undo: Button;
    defaults: Button;
}

export class ProcRowWindow {
    private parts: WindowParts | undefined;
    private readonly lines: SetLine[] = [];
    private readonly actions: LineActions;
    private readonly editor: ProcRuleEditor;
    private question: DefaultsQuestion | undefined;
    /** The question before a row is deleted, over the table. */
    private rowQuestion: DefaultsQuestion | undefined;
    private rowId: string | undefined;
    /** The rule set deleted last, to put back with Undo while its row shows. */
    private deleted: { rowId: string; index: number; ruleSet: ProcRuleSet } | undefined;

    constructor(
        private readonly locale: AddonLocale,
        private readonly edits: ProcRowsEdits,
        private readonly messages: MessagesService,
        private readonly noteGame: NoteGame,
        private readonly editorGame: EditorGame,
    ) {
        this.actions = {
            setFlag: (index, flag, isOn) => this.changeRow((rowId) => this.edits.setFlag(rowId, index, flag, isOn)),
            deleteRuleSet: (index) => this.deleteRuleSet(index),
            openEditor: (index) => this.openEditor(index),
            enableCdm: () => this.changeRow(() => this.noteGame.settings.change("cooldownManagerAccess", "full")),
            showTip: (owner, text) => this.showTip(owner, text),
        };
        this.editor = new ProcRuleEditor(editorGame, edits, {
            showSaved: () => this.refresh(),
            deleteRuleSet: (index) => this.deleteRuleSet(index),
        });
    }

    open(rowId: string): void {
        const parts = this.parts ?? this.createParts();
        // A name being typed goes to the row it was typed for
        if (parts.nameBox.HasFocus()) parts.nameBox.ClearFocus();
        if (this.rowId !== rowId) this.deleted = undefined;
        this.rowId = rowId;
        // Looked at: the spell is no longer marked "Check this spell"
        const row = this.edits.findRow(rowId);
        if (row !== undefined) this.edits.clearCheckSpell(row.spellId);
        this.editor.hide();
        showInFront(parts.window);
        this.refresh();
    }

    /** Shows what the row holds now; a name being typed stays. */
    refresh(): void {
        const parts = this.parts;
        const row = this.rowId !== undefined ? this.edits.findRow(this.rowId) : undefined;
        if (parts === undefined || !parts.window.IsShown()) return;
        if (row === undefined) return parts.window.Hide();
        const isOwn = this.edits.isOwnRow(row.id);
        parts.title.SetText(this.findTitle());
        parts.nameLabel.SetShown(isOwn);
        parts.nameBox.SetShown(isOwn);
        if (!parts.nameBox.HasFocus()) parts.nameBox.SetText(row.name ?? "");
        row.ruleSets.forEach((ruleSet, index) => {
            const line =
                this.lines[index] ?? createSetLine(parts.window, index, LINES_TOP + index * LINE_HEIGHT, this.locale, this.actions);
            this.lines[index] = line;
            const words = describeRuleSet(ruleSet, this.locale, this.editorGame.spells);
            fillSetLine(line, words, ruleSet, findRuleSetNote(ruleSet, this.noteGame), this.actions);
        });
        for (let i = row.ruleSets.length; i < this.lines.length; i++) this.lines[i]!.frame.Hide();
        const isEmpty = row.ruleSets.length === 0;
        parts.none.SetShown(isEmpty);
        // A row on an item starts from what an item may ask alone
        parts.starts.forEach((start, index) => {
            start.SetShown(isEmpty);
            start.SetEnabled(row.itemId === undefined || isForItems(STARTING_POINTS[index]!.conditions));
        });
        parts.undo.SetShown(this.deleted?.rowId === row.id);
        parts.defaults.SetShown(!isOwn && this.edits.isChanged(row.id));
        const lines = isEmpty ? 1 + math.ceil(STARTING_POINTS.length / START_COLUMNS) : row.ruleSets.length;
        parts.window.SetHeight(LINES_TOP + lines * LINE_HEIGHT + BOTTOM_HEIGHT);
    }

    /** The row's spell, and its name in brackets. */
    private findTitle(): string {
        const row = this.rowId !== undefined ? this.edits.findRow(this.rowId) : undefined;
        if (row === undefined) return "";
        const label = describeRowSpell(this.editorGame.spells, row.spellId) ?? string.format("%d", row.spellId);
        return row.name !== undefined ? `${label} (${row.name})` : label;
    }

    private changeRow(change: (this: void, rowId: string) => void): void {
        if (this.rowId !== undefined) change(this.rowId);
        this.refresh();
    }

    private deleteRuleSet(index: number): void {
        // The editor holds a rule set by its place, which this changes
        this.editor.hide();
        const rowId = this.rowId;
        const ruleSet = rowId !== undefined ? this.edits.deleteRuleSet(rowId, index) : undefined;
        if (rowId !== undefined && ruleSet !== undefined) this.deleted = { rowId, index, ruleSet };
        this.refresh();
    }

    /** Is the row shown one on an item? */
    private isItemRow(): boolean {
        return this.rowId !== undefined && this.edits.findRow(this.rowId)?.itemId !== undefined;
    }

    /** The editor on the rule set at this place (none: a new one of these conditions). */
    private openEditor(index: number | undefined, conditions?: ProcRuleSet["conditions"]): void {
        const row = this.rowId !== undefined ? this.edits.findRow(this.rowId) : undefined;
        if (row === undefined) return;
        this.editor.open(row.id, this.findTitle(), index, conditions ?? row.ruleSets[index ?? -1]?.conditions ?? []);
    }

    private createParts(): WindowParts {
        const window = createFrameWithBorder(WINDOW_NAME);
        window.SetWidth(WIDTH);
        window.SetPoint("CENTER", UIParent, "CENTER", 0, 0);
        window.SetFrameStrata("DIALOG");
        window.SetFrameLevel(WINDOW_LEVEL);
        window.EnableMouse(true);
        connectEscape(window);
        createCloseButton(window);
        window.HookScript("OnHide", () => this.editor.hide());
        const title = window.CreateFontString(undefined, "OVERLAY", "GameFontNormalLarge");
        title.SetPoint("TOP", window, "TOP", 0, -16);
        const nameLabel = this.addText(window, "GameFontHighlight", this.locale.getText("RULES_NAME"), 20, -46);
        const nameBox = this.createNameBox(window);
        this.addText(window, "GameFontNormal", this.locale.getText("RULES_GLOWING_WHEN"), AT.words, -78);
        for (const [x, text] of [
            [AT.enabled - 8, "COL_ENABLED"],
            [AT.log, "RULES_LOG"],
            [AT.note, "RULES_NOTE"],
        ] as [number, TextKey][])
            this.addText(window, "GameFontNormalSmall", this.locale.getText(text), x, -80);
        const none = this.addText(window, "GameFontHighlightSmall", this.locale.getText("RULES_NONE"), AT.words, -(LINES_TOP + 6));
        const starts = STARTING_POINTS.map((point, index) => this.createStart(window, point, index));
        this.parts = { window, title, nameLabel, nameBox, none, starts, ...this.createButtons(window) };
        return this.parts;
    }

    private createButtons(window: Frame): { undo: Button; defaults: Button } {
        const add = this.createButton(window, "BTN_ADD_RULE_SET", 16, () => undefined);
        add.SetWidth(BUTTON_WIDTH + 30);
        connectChoiceMenu(add, () =>
            STARTING_POINTS.map((point) => ({
                label: this.locale.getText(point.text),
                isChosen: () => false,
                choose: () => this.openEditor(undefined, point.conditions),
                isDisabled: this.isItemRow() && !isForItems(point.conditions),
                reason: this.locale.getText("REASON_NEEDS_SPELL"),
            })),
        );
        add.Show();
        const undo = this.createButton(window, "BTN_UNDO", 152, () => {
            this.editor.hide();
            const deleted = this.deleted;
            this.deleted = undefined;
            if (deleted !== undefined) this.edits.insertRuleSet(deleted.rowId, deleted.index, deleted.ruleSet);
            this.refresh();
        });
        const defaults = this.createButton(window, "BTN_DEFAULTS", 258, () =>
            this.confirmFirst(window, "Q_ROW_DEFAULTS", "BTN_DEFAULTS", (rowId) => {
                // The addon's list may have the deleted rule set again: no Undo to add it twice
                if (this.deleted?.rowId === rowId) this.deleted = undefined;
                this.edits.restoreDefaults(rowId);
            }),
        );
        const close = this.createButton(window, "BTN_CLOSE", WIDTH - 116, () => window.Hide());
        close.Show();
        return { undo, defaults };
    }

    /** A starting point of an empty row: it opens the editor on a new rule set of its conditions. */
    private createStart(window: Frame, point: (typeof STARTING_POINTS)[number], index: number): Button {
        const start = CreateFrame("Button", undefined, window, "UIPanelButtonTemplate");
        start.SetSize(START_WIDTH, 22);
        const column = index % START_COLUMNS;
        const line = 1 + math.floor(index / START_COLUMNS);
        start.SetPoint("TOPLEFT", window, "TOPLEFT", AT.words + column * (START_WIDTH + 10), -(LINES_TOP + line * LINE_HEIGHT));
        start.SetText(this.locale.getText(point.text));
        start.SetScript("OnClick", () => this.openEditor(undefined, point.conditions));
        return start;
    }

    /** Deletes a row of the player's once asked, the question over this window (the table); its rules window closes. */
    deleteRow(rowId: string, over: Frame): void {
        this.rowQuestion ??= new DefaultsQuestion(over, `${WINDOW_NAME}Delete`, {
            question: "",
            reset: this.locale.getText("BTN_DELETE_ROW"),
            cancel: this.locale.getText("BTN_CANCEL"),
        });
        this.rowQuestion.confirm(this.locale.getText("Q_DELETE_ROW"), this.locale.getText("BTN_DELETE_ROW"), () => {
            if (this.rowId === rowId) this.parts?.window.Hide();
            // A new row may take its ID: no Undo of this one's there
            if (this.deleted?.rowId === rowId) this.deleted = undefined;
            this.edits.deleteRow(rowId);
        });
    }

    /** Asks first, then does it to the row shown. */
    private confirmFirst(window: Frame, question: TextKey, yes: TextKey, onYes: (this: void, rowId: string) => void): void {
        this.question ??= new DefaultsQuestion(window, `${WINDOW_NAME}Question`, {
            question: "",
            reset: this.locale.getText(yes),
            cancel: this.locale.getText("BTN_CANCEL"),
        });
        this.question.confirm(this.locale.getText(question), this.locale.getText(yes), () => {
            this.editor.hide();
            this.changeRow(onYes);
        });
    }

    /** Takes the name as the box lets go; one another row of the spell has is refused, and the chat says why. */
    private createNameBox(window: Frame): EditBox {
        const box = CreateFrame("EditBox", undefined, window, "InputBoxTemplate");
        box.SetSize(200, 20);
        box.SetPoint("TOPLEFT", window, "TOPLEFT", 74, -42);
        box.SetAutoFocus(false);
        box.SetMaxLetters(40);
        box.SetScript("OnEnterPressed", () => box.ClearFocus());
        box.SetScript("OnEditFocusLost", () => {
            const name = strtrim(box.GetText() ?? "");
            if (this.rowId === undefined) return;
            if (!this.edits.changeRowName(this.rowId, name !== "" ? name : undefined))
                this.messages.say(this.locale.getText("MSG_ROW_NAME_TAKEN"));
            this.refresh();
        });
        return box;
    }

    private createButton(window: Frame, text: TextKey, x: number, onClick: (this: void) => void): Button {
        const button = CreateFrame("Button", undefined, window, "UIPanelButtonTemplate");
        button.SetSize(BUTTON_WIDTH, 22);
        button.SetPoint("BOTTOMLEFT", window, "BOTTOMLEFT", x, 18);
        button.SetText(this.locale.getText(text));
        button.SetScript("OnClick", onClick);
        return button;
    }

    private addText(window: Frame, font: string, text: string, x: number, y: number): FontString {
        const label = window.CreateFontString(undefined, "OVERLAY", font);
        label.SetPoint("TOPLEFT", window, "TOPLEFT", x, y);
        label.SetText(text);
        return label;
    }

    private showTip(owner: Frame, text: string): void {
        GameTooltip.SetOwner(owner, "ANCHOR_RIGHT");
        GameTooltip.SetText(text, 1, 1, 1, 1, true);
        GameTooltip.Show();
    }
}

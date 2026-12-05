// The rules window of a proc row, opened by its gear on the Procs tab: the row's name (a row of the player's), and its rule
// sets as a small table: what each says, its Enabled, its Log and a Note, and a bin far from Enabled (a deletion can be
// undone while the window shows the row). A built-in row the player changed goes back to the addon's with Defaults; a row of
// the player's can be deleted.
import { connectEscape, createCloseButton, createFrameWithBorder, DefaultsQuestion, type MessagesService } from "@wowkit/ui";
import type { SpellsService } from "@wowkit/wow";
import type { AddonLocale } from "../locale/locale.interface";
import type { TextKey } from "../locale/texts.constants";
import type { ProcRowsEdits, RuleSetFlag } from "../glows/proc-rows-edits";
import type { ProcRuleSet } from "../glows/proc-rows.interface";
import { describeRuleSet } from "./proc-rule-words";
import { findRuleSetNote, type NoteGame } from "./proc-row-notes";

const WINDOW_NAME = "GlowingBarsProcRow";
const WIDTH = 620;
/** Over the table it is opened from. */
const WINDOW_LEVEL = 500;
const LINE_HEIGHT = 26;
/** Where the rule sets start, under the name and the headers; the buttons take the bottom. */
const LINES_TOP = 100;
const BOTTOM_HEIGHT = 56;
/** Where each column of a rule set's line starts. */
const AT = { words: 20, enabled: 334, log: 390, note: 436, bin: WIDTH - 46 };
const ALERT_ICON = "Interface\\DialogFrame\\UI-Dialog-Icon-AlertNew";
const BIN_TEXTURE = "Interface\\Buttons\\UI-GroupLoot-Pass-Up";

/** The widgets of one rule set's line, made once and reused. */
interface SetLine {
    frame: Frame;
    words: FontString;
    enabled: CheckButton;
    log: CheckButton;
    icon: Texture;
    note: FontString;
    noteHover: Frame;
    bin: Button;
}

interface WindowParts {
    window: Frame;
    title: FontString;
    nameLabel: FontString;
    nameBox: EditBox;
    none: FontString;
    undo: Button;
    defaults: Button;
    deleteRow: Button;
}

export class ProcRowWindow {
    private parts: WindowParts | undefined;
    private readonly lines: SetLine[] = [];
    private question: DefaultsQuestion | undefined;
    private rowId: string | undefined;
    /** The rule set deleted last, to put back with Undo while its row shows. */
    private deleted: { rowId: string; index: number; ruleSet: ProcRuleSet } | undefined;

    constructor(
        private readonly locale: AddonLocale,
        private readonly spells: SpellsService,
        private readonly edits: ProcRowsEdits,
        private readonly messages: MessagesService,
        private readonly noteGame: NoteGame,
    ) {}

    open(rowId: string): void {
        const parts = this.parts ?? this.createParts();
        if (this.rowId !== rowId) this.deleted = undefined;
        this.rowId = rowId;
        parts.window.Show();
        this.refresh();
    }

    /** Shows what the row holds now; a name being typed stays. */
    refresh(): void {
        const parts = this.parts;
        const row = this.rowId !== undefined ? this.edits.findRow(this.rowId) : undefined;
        if (parts === undefined || !parts.window.IsShown()) return;
        if (row === undefined) return parts.window.Hide();
        const isOwn = this.edits.isOwnRow(row.id);
        const label = this.spells.getSpellLabel(row.spellId) ?? string.format("%d", row.spellId);
        parts.title.SetText(row.name !== undefined ? `${label} (${row.name})` : label);
        parts.nameLabel.SetShown(isOwn);
        parts.nameBox.SetShown(isOwn);
        if (!parts.nameBox.HasFocus()) parts.nameBox.SetText(row.name ?? "");
        row.ruleSets.forEach((ruleSet, index) => this.fillLine(this.takeLine(parts.window, index), ruleSet));
        for (let i = row.ruleSets.length; i < this.lines.length; i++) this.lines[i]!.frame.Hide();
        parts.none.SetShown(row.ruleSets.length === 0);
        parts.undo.SetShown(this.deleted?.rowId === row.id);
        parts.defaults.SetShown(!isOwn && this.edits.isChanged(row.id));
        parts.deleteRow.SetShown(isOwn);
        parts.window.SetHeight(LINES_TOP + math.max(1, row.ruleSets.length) * LINE_HEIGHT + BOTTOM_HEIGHT);
    }

    private fillLine(line: SetLine, ruleSet: ProcRuleSet): void {
        line.words.SetText(describeRuleSet(ruleSet, this.locale, this.spells));
        line.enabled.SetChecked(ruleSet.isOff !== true);
        line.log.SetChecked(ruleSet.isLogged === true);
        const note = findRuleSetNote(ruleSet, this.noteGame);
        line.note.SetText(note?.text ?? "");
        line.icon.SetShown(note?.isWarning === true);
        line.noteHover.SetShown(note?.tip !== undefined);
        line.noteHover.SetScript("OnEnter", () => this.showTip(line.noteHover, note?.tip ?? ""));
        line.frame.Show();
    }

    private takeLine(window: Frame, index: number): SetLine {
        const line = this.lines[index] ?? this.createLine(window, index);
        this.lines[index] = line;
        return line;
    }

    private createLine(window: Frame, index: number): SetLine {
        const frame = CreateFrame("Frame", undefined, window);
        frame.SetSize(WIDTH - 32, LINE_HEIGHT);
        frame.SetPoint("TOPLEFT", window, "TOPLEFT", 0, -(LINES_TOP + index * LINE_HEIGHT));
        const words = frame.CreateFontString(undefined, "OVERLAY", "GameFontHighlightSmall");
        words.SetPoint("LEFT", frame, "LEFT", AT.words, 0);
        words.SetWidth(AT.enabled - AT.words - 8);
        words.SetJustifyH("LEFT");
        frame.EnableMouse(true);
        frame.SetScript("OnEnter", () => this.showTip(frame, words.GetText() ?? ""));
        frame.SetScript("OnLeave", () => GameTooltip.Hide());
        const enabled = this.createBox(frame, AT.enabled, index, "isOff");
        const log = this.createBox(frame, AT.log, index, "isLogged");
        log.SetScript("OnEnter", () => this.showTip(log, this.locale.getText("TIP_RULES_LOG")));
        log.SetScript("OnLeave", () => GameTooltip.Hide());
        const icon = frame.CreateTexture(undefined, "ARTWORK");
        icon.SetSize(16, 16);
        icon.SetPoint("LEFT", frame, "LEFT", AT.note, 0);
        icon.SetTexture(ALERT_ICON);
        const note = frame.CreateFontString(undefined, "OVERLAY", "GameFontNormalSmall");
        note.SetPoint("LEFT", frame, "LEFT", AT.note + 18, 0);
        note.SetWidth(AT.bin - AT.note - 24);
        note.SetJustifyH("LEFT");
        const noteHover = CreateFrame("Frame", undefined, frame);
        noteHover.SetAllPoints(note);
        noteHover.EnableMouse(true);
        noteHover.SetScript("OnLeave", () => GameTooltip.Hide());
        return { frame, words, enabled, log, icon, note, noteHover, bin: this.createBin(frame, index) };
    }

    /** Enabled switches the rule set (it saves "off"), Log its lines in the chat. */
    private createBox(frame: Frame, x: number, index: number, flag: RuleSetFlag): CheckButton {
        const box = CreateFrame("CheckButton", undefined, frame, "UICheckButtonTemplate");
        box.SetSize(24, 24);
        box.SetPoint("LEFT", frame, "LEFT", x, 0);
        box.SetScript("OnClick", () => {
            if (this.rowId === undefined) return;
            const isChecked = box.GetChecked();
            this.edits.setFlag(this.rowId, index, flag, flag === "isOff" ? !isChecked : isChecked);
            this.refresh();
        });
        return box;
    }

    private createBin(frame: Frame, index: number): Button {
        const bin = CreateFrame("Button", undefined, frame);
        bin.SetSize(20, 20);
        bin.SetPoint("LEFT", frame, "LEFT", AT.bin, 0);
        bin.SetNormalTexture(BIN_TEXTURE);
        bin.SetScript("OnEnter", () => this.showTip(bin, this.locale.getText("TIP_RULES_DELETE")));
        bin.SetScript("OnLeave", () => GameTooltip.Hide());
        bin.SetScript("OnClick", () => {
            const rowId = this.rowId;
            const ruleSet = rowId !== undefined ? this.edits.deleteRuleSet(rowId, index) : undefined;
            if (rowId !== undefined && ruleSet !== undefined) this.deleted = { rowId, index, ruleSet };
            this.refresh();
        });
        return bin;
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
        this.parts = { window, title, nameLabel, nameBox, none, ...this.createButtons(window) };
        return this.parts;
    }

    private createButtons(window: Frame): { undo: Button; defaults: Button; deleteRow: Button } {
        const undo = this.createButton(window, "BTN_UNDO", 16, () => {
            const deleted = this.deleted;
            this.deleted = undefined;
            if (deleted !== undefined) this.edits.insertRuleSet(deleted.rowId, deleted.index, deleted.ruleSet);
            this.refresh();
        });
        const defaults = this.createButton(window, "BTN_DEFAULTS", 126, () =>
            this.confirmFirst(window, "Q_ROW_DEFAULTS", "BTN_DEFAULTS", (rowId) => this.edits.restoreDefaults(rowId)),
        );
        const deleteRow = this.createButton(window, "BTN_DELETE_ROW", 236, () =>
            this.confirmFirst(window, "Q_DELETE_ROW", "BTN_DELETE_ROW", (rowId) => this.edits.deleteRow(rowId)),
        );
        const close = this.createButton(window, "BTN_CLOSE", WIDTH - 116, () => window.Hide());
        close.Show();
        return { undo, defaults, deleteRow };
    }

    /** Asks first, then does it to the row shown. */
    private confirmFirst(window: Frame, question: TextKey, yes: TextKey, onYes: (this: void, rowId: string) => void): void {
        this.question ??= new DefaultsQuestion(window, `${WINDOW_NAME}Question`, {
            question: "",
            reset: this.locale.getText(yes),
            cancel: this.locale.getText("BTN_CANCEL"),
        });
        this.question.confirm(this.locale.getText(question), this.locale.getText(yes), () => {
            if (this.rowId !== undefined) onYes(this.rowId);
            this.refresh();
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
        button.SetSize(100, 22);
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

// The editor of one rule set, over the rules window: its conditions, all of which must hold (AND), a line each; + And adds
// one. Save keeps the rule set (a new one goes at the end of the row's), Delete takes it out (the window's Undo brings it
// back), Cancel leaves it as it was. Under each condition what to know of it: a choice still to make, fade only in a fight,
// or one the game decides past the 3 a glow can take.
import { connectEscape, createCloseButton, createFrameWithBorder, showInFront } from "@wowkit/ui";
import type { TextKey } from "../locale/texts.constants";
import { MAX_GATES } from "../glows/hidden-gates";
import type { ProcRowsEdits } from "../glows/proc-rows-edits";
import type { ProcCondition } from "../glows/proc-rows.interface";
import { ITEM_CONDITION_TYPES } from "../glows/proc-rules.interface";
import { createCondition, isComplete, isGated, listBuffIds, listCooldownIds } from "./proc-condition-choices";
import { ConditionLine, CONDITION_HEIGHT, type EditorGame, type LineOwner } from "./proc-condition-line";

const EDITOR_NAME = "GlowingBarsRuleSet";
const WIDTH = 560;
/** Its first level, above the rules window's; a click there brings that forward, so each opening brings it to the front (showInFront). */
const EDITOR_LEVEL = 600;
const LINES_TOP = 70;
const LINES_LEFT = 24;
const BOTTOM_HEIGHT = 84;

/** What the rules window does for the editor: shows a saved rule set, and deletes one so that Undo can bring it back. */
export interface EditorWindow {
    showSaved(this: void): void;
    deleteRuleSet(this: void, index: number): void;
}

interface EditorParts {
    editor: Frame;
    title: FontString;
    and: Button;
    save: Button;
    remove: Button;
}

export class ProcRuleEditor implements LineOwner {
    private parts: EditorParts | undefined;
    private readonly lines: ConditionLine[] = [];
    private conditions: ProcCondition[] = [];
    private rowId: string | undefined;
    /** The rule set edited, by its place in the row's; none: a new one. */
    private index: number | undefined;
    private buffIds: number[] | undefined;
    private cooldownIds: number[] | undefined;

    constructor(
        readonly game: EditorGame,
        private readonly edits: ProcRowsEdits,
        private readonly window: EditorWindow,
    ) {}

    /** Is the rule set of a row on an item? */
    isForItem(): boolean {
        return this.rowId !== undefined && this.edits.findRow(this.rowId)?.itemId !== undefined;
    }

    /** Opens on the rule set at this place of the row (none: a new one, of these conditions). */
    open(rowId: string, title: string, index: number | undefined, conditions: ProcCondition[]): void {
        const parts = this.parts ?? this.createParts();
        this.rowId = rowId;
        this.index = index;
        this.conditions = conditions.map((condition) => ({ ...condition }));
        this.buffIds = undefined;
        this.cooldownIds = undefined;
        for (const line of this.lines) line.reset();
        parts.title.SetText(string.format(this.game.locale.getText("EDITOR_TITLE"), title));
        showInFront(parts.editor);
        this.refresh();
    }

    hide(): void {
        this.parts?.editor.Hide();
    }

    listConditions(): ProcCondition[] {
        return this.conditions;
    }

    changeCondition(index: number, condition: ProcCondition | undefined): void {
        if (condition !== undefined) this.conditions[index] = condition;
        else this.conditions.splice(index, 1);
        // The lines after a deleted one show the conditions after it: what was typed into them goes
        if (condition === undefined) for (const line of this.lines) line.reset();
        this.refresh();
    }

    /** The spells with a cooldown to pick from, worked out once an opening. */
    listCooldownIds(): number[] {
        this.cooldownIds ??= listCooldownIds(this.game.spells, this.game.cooldowns);
        return this.cooldownIds;
    }

    /** The buffs to pick from, worked out once an opening. */
    listBuffIds(): number[] {
        const { player, viewer, spells } = this.game;
        this.buffIds ??= listBuffIds(player.getClassToken(), this.edits.listOwnRows(), viewer, spells);
        return this.buffIds;
    }

    private refresh(): void {
        const parts = this.parts!;
        let gates = 0;
        this.conditions.forEach((condition, index) => {
            if (isGated(condition.type)) gates++;
            const { text, isWarning } = this.findMeaning(condition, gates);
            const line = this.lines[index] ?? this.createLine(parts.editor, index);
            line.fill(condition, text !== undefined ? this.game.locale.getText(text) : "", isWarning);
        });
        for (let i = this.conditions.length; i < this.lines.length; i++) this.lines[i]!.hide();
        const linesHeight = this.conditions.length * CONDITION_HEIGHT;
        parts.and.SetPoint("TOPLEFT", parts.editor, "TOPLEFT", LINES_LEFT, -(LINES_TOP + linesHeight + 4));
        const isSavable = (condition: ProcCondition) => isComplete(condition) && !this.isSpellOnly(condition);
        parts.save.SetEnabled(this.conditions.length > 0 && this.conditions.every((condition) => isSavable(condition)));
        parts.remove.SetShown(this.index !== undefined);
        parts.editor.SetHeight(LINES_TOP + linesHeight + BOTTOM_HEIGHT);
    }

    /** What to know of the condition, the n-th the game decides: a choice to make, too many gates, fade only, or nothing. */
    private findMeaning(condition: ProcCondition, gates: number): { text?: TextKey; isWarning: boolean } {
        if (!isComplete(condition)) return { text: "COND_INCOMPLETE", isWarning: true };
        if (this.isSpellOnly(condition)) return { text: "NOTE_NEEDS_SPELL", isWarning: true };
        if (!isGated(condition.type)) return { isWarning: false };
        return gates > MAX_GATES ? { text: "NOTE_TOO_MANY_IN_COMBAT", isWarning: true } : { text: "NOTE_FADE_ONLY", isWarning: false };
    }

    /** Does the condition ask something of a spell, on an item's row (where it lights nothing)? */
    private isSpellOnly(condition: ProcCondition): boolean {
        return this.isForItem() && !ITEM_CONDITION_TYPES.includes(condition.type);
    }

    private createLine(editor: Frame, index: number): ConditionLine {
        const line = new ConditionLine(editor, index, this, LINES_LEFT, LINES_TOP + index * CONDITION_HEIGHT);
        this.lines[index] = line;
        return line;
    }

    private save(): void {
        // A box being typed in hands over its number as it lets go: a click on Save does not take it away
        for (const line of this.lines) line.takeTyped();
        if (this.rowId !== undefined) this.edits.saveRuleSet(this.rowId, this.index, this.conditions);
        this.hide();
        this.window.showSaved();
    }

    private createParts(): EditorParts {
        const editor = createFrameWithBorder(EDITOR_NAME);
        editor.SetWidth(WIDTH);
        editor.SetPoint("CENTER", UIParent, "CENTER", 0, 40);
        editor.SetFrameStrata("DIALOG");
        editor.SetFrameLevel(EDITOR_LEVEL);
        editor.EnableMouse(true);
        connectEscape(editor);
        createCloseButton(editor);
        const title = editor.CreateFontString(undefined, "OVERLAY", "GameFontNormalLarge");
        title.SetPoint("TOP", editor, "TOP", 0, -16);
        const allOf = editor.CreateFontString(undefined, "OVERLAY", "GameFontNormal");
        allOf.SetPoint("TOPLEFT", editor, "TOPLEFT", LINES_LEFT, -46);
        allOf.SetText(this.game.locale.getText("EDITOR_ALL_OF"));
        const and = this.createButton(editor, "BTN_AND", () => {
            // An item's row starts from what an item may ask
            this.conditions.push(createCondition(this.isForItem() ? "myHealth" : "usable", undefined));
            this.refresh();
        });
        const remove = this.createButton(editor, "BTN_DELETE", () => {
            const index = this.index;
            this.hide();
            if (index !== undefined) this.window.deleteRuleSet(index);
        });
        remove.SetPoint("BOTTOMLEFT", editor, "BOTTOMLEFT", WIDTH - 336, 18);
        const cancel = this.createButton(editor, "BTN_CANCEL", () => this.hide());
        cancel.SetPoint("BOTTOMLEFT", editor, "BOTTOMLEFT", WIDTH - 226, 18);
        const save = this.createButton(editor, "BTN_SAVE", () => this.save());
        save.SetPoint("BOTTOMLEFT", editor, "BOTTOMLEFT", WIDTH - 116, 18);
        this.parts = { editor, title, and, save, remove };
        return this.parts;
    }

    private createButton(editor: Frame, text: TextKey, onClick: (this: void) => void): Button {
        const button = CreateFrame("Button", undefined, editor, "UIPanelButtonTemplate");
        button.SetSize(100, 22);
        button.SetText(this.game.locale.getText(text));
        button.SetScript("OnClick", onClick);
        return button;
    }
}

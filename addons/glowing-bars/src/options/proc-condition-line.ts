// One condition's line in the rule set editor: NOT (a condition the game decides in a fight takes a compare instead: "not
// below 3 stacks" is "3 or more"), its type, its value (a buff from the list or by its ID, a creature type, a role, a stance),
// its compare and number, a bin, and under them what to know of it.
import { connectChoiceMenu, type MenuChoice } from "@wowkit/ui";
import type { CooldownsService, CooldownViewerService, PlayerService, SpellsService } from "@wowkit/wow";
import type { AddonLocale } from "../locale/locale.interface";
import { MAX_GATES } from "../glows/hidden-gates";
import { ITEM_CONDITION_TYPES, type ProcConditionType } from "../glows/proc-rules.interface";
import type { ProcCondition } from "../glows/proc-rows.interface";
import { CHOSEN_TYPES, createCondition, isBuffType, isCompared, isGated, isSpellPicked, OFFERED_TYPES } from "./proc-condition-choices";
import { CREATURE_TEXTS, describeType, describeValue, isAtLeast, isSavedAtLeast, ROLE_TEXTS } from "./proc-rule-words";
import { connectIdDrop, writeSpellId } from "./id-drop";
import { IdPreview } from "./id-preview";

/** What the editor needs of the game. */
export interface EditorGame {
    locale: AddonLocale;
    spells: SpellsService;
    player: PlayerService;
    viewer: CooldownViewerService;
    cooldowns: CooldownsService;
}

/** What a line needs of its editor: the rule set's conditions, a way to change one (none: taken out), the buffs offered. */
export interface LineOwner {
    readonly game: EditorGame;
    listConditions(): ProcCondition[];
    changeCondition(index: number, condition: ProcCondition | undefined): void;
    listBuffIds(): number[];
    /** The spells to pick for Spell off cooldown. */
    listCooldownIds(): number[];
    /** Is the rule set of a row on an item (a condition of a spell lights nothing on it)? */
    isForItem(): boolean;
}

export const CONDITION_HEIGHT = 44;
/** Where each box starts; the compare of a percent takes the value's place. */
const AT = { not: 0, type: 60, value: 204, compare: 358 };
const WIDTH = { not: 56, type: 140, value: 150, compare: 76, number: 36 };
const BOX_HEIGHT = 22;
const BIN_TEXTURE = "Interface\\Buttons\\UI-GroupLoot-Pass-Up";
const WARNING_COLOR = [1, 0.3, 0.2] as const;
const NOTE_COLOR = [0.6, 0.6, 0.6] as const;
const MOST_STACKS = 99;
const MOST_PERCENT = 100;
const MOST_COMBO_POINTS = 5;
/** The "Other (ID)…" box in the value's place, and the spell it is beside it (its icon and name, cut short). */
const OTHER_ID_WIDTH = 60;
const OTHER_NAME_WIDTH = WIDTH.value - OTHER_ID_WIDTH - 38;
/** A spell's icon in front of its name on the value's button. */
const ICON_NAME_FORMAT = "|T%d:14:14|t %s";

export class ConditionLine {
    private readonly frame: Frame;
    private readonly not: Button;
    private readonly typeBox: Button;
    private readonly value: Button;
    private readonly idBox: EditBox;
    private readonly compare: Button;
    private readonly number: EditBox;
    private readonly meaning: FontString;
    /** "Other (ID)…" was picked: the buff is typed by its ID. */
    private isOtherId = false;

    constructor(
        parent: Frame,
        private readonly index: number,
        private readonly owner: LineOwner,
        left: number,
        top: number,
    ) {
        const frame = CreateFrame("Frame", undefined, parent);
        frame.SetSize(500, CONDITION_HEIGHT);
        frame.SetPoint("TOPLEFT", parent, "TOPLEFT", left, -top);
        this.frame = frame;
        this.not = this.createMenuButton(AT.not, WIDTH.not, () => this.listNotChoices());
        this.typeBox = this.createMenuButton(AT.type, WIDTH.type, () => this.listTypeChoices());
        this.value = this.createMenuButton(AT.value, WIDTH.value, () => this.listValueChoices());
        this.idBox = this.createNumberBox(OTHER_ID_WIDTH, 7, (text) => this.takeId(text));
        this.idBox.SetPoint("LEFT", frame, "TOPLEFT", AT.value + 6, -BOX_HEIGHT / 2);
        // A spell dragged onto it, or shift-clicked: its ID, taken at once; the spell shows beside it, hidden with it
        connectIdDrop(this.idBox, writeSpellId, () => this.takeId(strtrim(this.idBox.GetText() ?? "")));
        new IdPreview(owner.game.locale, owner.game.spells).attach(this.idBox, this.idBox, OTHER_NAME_WIDTH);
        this.compare = this.createMenuButton(AT.compare, WIDTH.compare, () => this.listCompareChoices());
        this.number = this.createNumberBox(WIDTH.number, 2, (text) => this.takeNumber(text));
        this.meaning = frame.CreateFontString(undefined, "OVERLAY", "GameFontHighlightSmall");
        this.meaning.SetPoint("TOPLEFT", frame, "TOPLEFT", AT.type + 4, -BOX_HEIGHT - 4);
        this.createBin();
    }

    /** A new rule set in the editor: nothing of the last one's typing stays. */
    reset(): void {
        this.isOtherId = false;
    }

    /** Shows the condition, what to know of it under it (a warning in red). */
    fill(condition: ProcCondition, meaning: string, isWarning: boolean): void {
        const { locale } = this.owner.game;
        this.not.SetText(condition.isNot === true && !isCompared(condition.type) ? locale.getText("COND_NOT") : "");
        this.typeBox.SetText(describeType(condition.type, locale));
        this.fillValue(condition);
        this.fillCompare(condition);
        this.meaning.SetText(meaning);
        const [red, green, blue] = isWarning ? WARNING_COLOR : NOTE_COLOR;
        this.meaning.SetTextColor(red, green, blue);
        this.frame.Show();
    }

    /** The value's box: a list, or the ID typed in for a buff or a spell not on it. */
    private fillValue(condition: ProcCondition): void {
        const isListed = condition.value === undefined || this.listSpells(condition.type).includes(condition.value);
        const isOther = isSpellPicked(condition.type) && (this.isOtherId || !isListed);
        this.value.SetShown(CHOSEN_TYPES.includes(condition.type) && !isOther);
        this.value.SetText(this.describeChosen(condition));
        this.idBox.SetShown(isOther);
        if (isOther && !this.idBox.HasFocus())
            this.idBox.SetText(condition.value !== undefined ? string.format("%d", condition.value) : "");
    }

    /** What the value's button says: its choice (a spell's with its icon in front), or that it is to be chosen. */
    private describeChosen({ type: conditionType, value }: ProcCondition): string {
        const { locale, spells } = this.owner.game;
        if (value === undefined) return locale.getText("COND_CHOOSE");
        const text = describeValue(isBuffType(conditionType) ? "buff" : conditionType, value, locale, spells);
        const isSpell = isSpellPicked(conditionType) || conditionType === "myStance";
        const iconId = isSpell ? spells.getSpellInfo(value)?.iconID : undefined;
        return iconId !== undefined ? string.format(ICON_NAME_FORMAT, iconId, text) : text;
    }

    /** The compare and its number: after the buff for its stacks, in the value's place for a percent or combo points. */
    private fillCompare(condition: ProcCondition): void {
        const isShown = isCompared(condition.type);
        this.compare.SetShown(isShown);
        this.number.SetShown(isShown);
        if (!isShown) return;
        const x = condition.type === "buffStacks" ? AT.compare : AT.value;
        this.compare.SetPoint("LEFT", this.frame, "TOPLEFT", x, -BOX_HEIGHT / 2);
        this.number.SetPoint("LEFT", this.frame, "TOPLEFT", x + WIDTH.compare + 10, -BOX_HEIGHT / 2);
        this.compare.SetText(this.owner.game.locale.getText(isAtLeast(condition) ? "COMPARE_AT_LEAST" : "COMPARE_BELOW"));
        const number = condition.type === "buffStacks" ? condition.stacks : condition.value;
        if (!this.number.HasFocus()) this.number.SetText(string.format("%d", number ?? 0));
    }

    hide(): void {
        this.frame.Hide();
    }

    /** The ID or number being typed is taken now, as the box lets go of it. */
    takeTyped(): void {
        if (this.idBox.HasFocus()) this.idBox.ClearFocus();
        if (this.number.HasFocus()) this.number.ClearFocus();
    }

    /** The spells the value's list offers: the buffs, or the spells with a cooldown. */
    private listSpells(conditionType: ProcConditionType): number[] {
        return conditionType === "spellReady" ? this.owner.listCooldownIds() : this.owner.listBuffIds();
    }

    private findCondition(): ProcCondition {
        return this.owner.listConditions()[this.index]!;
    }

    /** Is there a condition at the line's place: a box may let go after its line's was deleted (the editor closing)? */
    private hasCondition(): boolean {
        return this.owner.listConditions()[this.index] !== undefined;
    }

    private change(changes: Partial<ProcCondition>): void {
        if (!this.hasCondition()) return;
        this.owner.changeCondition(this.index, { ...this.findCondition(), ...changes });
    }

    private listNotChoices(): MenuChoice[] {
        const condition = this.findCondition();
        const { locale } = this.owner.game;
        return [
            {
                label: locale.getText("COND_NOT_NONE"),
                isChosen: () => condition.isNot !== true,
                choose: () => this.change({ isNot: undefined }),
            },
            {
                label: locale.getText("COND_NOT"),
                isChosen: () => condition.isNot === true && !isCompared(condition.type),
                choose: () => this.change({ isNot: true }),
                isDisabled: isCompared(condition.type),
                reason: locale.getText("REASON_COMPARE"),
            },
        ];
    }

    /**
     * Each type the editor offers; one the game decides greyed once 3 others are, a stance greyed with no stance bar, one of a
     * spell greyed on an item's row.
     */
    private listTypeChoices(): MenuChoice[] {
        const condition = this.findCondition();
        const { locale, player } = this.owner.game;
        const others = this.owner.listConditions().filter((other, at) => at !== this.index && isGated(other.type)).length;
        const hasForms = player.listShapeshiftForms().length > 0;
        const isItem = this.owner.isForItem();
        const choices = OFFERED_TYPES.map((offered): MenuChoice => {
            const isFull = isGated(offered) && others >= MAX_GATES;
            const isFormless = offered === "myStance" && !hasForms;
            const isSpellOnly = isItem && !ITEM_CONDITION_TYPES.includes(offered);
            return {
                label: describeType(offered, locale),
                isChosen: () => condition.type === offered,
                choose: () => this.changeType(offered),
                isDisabled: isFull || isFormless || isSpellOnly,
                reason: locale.getText(isSpellOnly ? "REASON_NEEDS_SPELL" : isFull ? "REASON_MAX_GATES" : "REASON_NO_FORMS"),
            };
        });
        const tree = { label: describeType("myTree", locale), isChosen: () => condition.type === "myTree", choose: () => undefined };
        return [...choices, { ...tree, isDisabled: true, reason: locale.getText("REASON_TALENT_COLUMN") }];
    }

    private changeType(conditionType: ProcConditionType): void {
        this.isOtherId = false;
        this.owner.changeCondition(this.index, createCondition(conditionType, this.findCondition()));
    }

    private listValueChoices(): MenuChoice[] {
        const condition = this.findCondition();
        const { locale, spells, player } = this.owner.game;
        const pick = (value: number, label: string): MenuChoice => ({
            label,
            isChosen: () => condition.value === value,
            choose: () => this.change({ value }),
        });
        if (condition.type === "targetType") return CREATURE_TEXTS.map(([value, text]) => pick(value, locale.getText(text)));
        if (condition.type === "myRole") return ROLE_TEXTS.map(([value, text]) => pick(value, locale.getText(text)));
        if (condition.type === "myTree") return [1, 2, 3].map((tree) => pick(tree, describeValue("myTree", tree, locale, spells)));
        if (condition.type === "myStance")
            return player.listShapeshiftForms().map(({ spellId }) => pick(spellId, describeValue("myStance", spellId, locale, spells)));
        const listed = this.listSpells(condition.type).map((spellId) => pick(spellId, describeValue("buff", spellId, locale, spells)));
        const other = { label: locale.getText("COND_OTHER_ID"), isChosen: () => false, choose: () => this.chooseOtherId() };
        return [...listed, other];
    }

    private chooseOtherId(): void {
        this.isOtherId = true;
        this.change({ value: undefined });
        this.idBox.SetFocus();
    }

    private listCompareChoices(): MenuChoice[] {
        const condition = this.findCondition();
        const { locale } = this.owner.game;
        const choose = (isAtLeastChosen: boolean) =>
            this.change({ isNot: isSavedAtLeast(condition.type) !== isAtLeastChosen ? true : undefined });
        return [
            { label: locale.getText("COMPARE_AT_LEAST"), isChosen: () => isAtLeast(condition), choose: () => choose(true) },
            { label: locale.getText("COMPARE_BELOW"), isChosen: () => !isAtLeast(condition), choose: () => choose(false) },
        ];
    }

    /**
     * A buff's or a spell's ID typed in. An empty box stays as it lets go (a click into the spellbook, to drag a spell onto
     * it); another type goes back to the list.
     */
    private takeId(text: string): void {
        const id = tonumber(text);
        this.change({ value: id !== undefined && id > 0 ? math.floor(id) : undefined });
    }

    /** The stacks, the percent or the combo points typed in, kept within what makes sense. */
    private takeNumber(text: string): void {
        if (!this.hasCondition()) return;
        const condition = this.findCondition();
        const number = tonumber(text);
        const isStacks = condition.type === "buffStacks";
        if (number === undefined) return this.change({});
        const most = isStacks ? MOST_STACKS : condition.type === "comboPoints" ? MOST_COMBO_POINTS : MOST_PERCENT;
        const kept = math.max(1, math.min(most, math.floor(number)));
        this.change(isStacks ? { stacks: kept } : { value: kept });
    }

    private createMenuButton(x: number, width: number, listChoices: (this: void) => MenuChoice[]): Button {
        const button = CreateFrame("Button", undefined, this.frame, "UIPanelButtonTemplate");
        button.SetSize(width, BOX_HEIGHT);
        button.SetPoint("LEFT", this.frame, "TOPLEFT", x, -BOX_HEIGHT / 2);
        connectChoiceMenu(button, listChoices);
        return button;
    }

    /** A box of digits that hands over what was typed as it lets go (Enter, a click elsewhere). */
    private createNumberBox(width: number, letters: number, take: (this: void, text: string) => void): EditBox {
        const box = CreateFrame("EditBox", undefined, this.frame, "InputBoxTemplate");
        box.SetSize(width, BOX_HEIGHT - 2);
        box.SetAutoFocus(false);
        box.SetNumeric(true);
        box.SetMaxLetters(letters);
        box.SetScript("OnEnterPressed", () => box.ClearFocus());
        box.SetScript("OnEditFocusLost", () => take(strtrim(box.GetText() ?? "")));
        return box;
    }

    private createBin(): void {
        const bin = CreateFrame("Button", undefined, this.frame);
        bin.SetSize(20, 20);
        bin.SetPoint("LEFT", this.frame, "TOPLEFT", 476, -BOX_HEIGHT / 2);
        bin.SetNormalTexture(BIN_TEXTURE);
        bin.SetScript("OnClick", () => {
            // A click takes no box's focus: what is typed goes to this condition now, not to the one that takes its place
            this.takeTyped();
            this.owner.changeCondition(this.index, undefined);
        });
    }
}

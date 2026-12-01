// What the table of looks lets the player pick from a list (the sound, how often it repeats, when the reminder shows, for
// how long and how it moves), and a color from the game's picker.
import { OnEvent } from "@wowkit/core";
import { MessageWindow } from "./message-window";
import { connectChoiceMenu, listSoundChoices, type MessagesService } from "@wowkit/ui";
import type { AddonLocale } from "../locale/locale.interface";
import {
    ANIMATION_CHOICES,
    CUSTOM_SOUND_FOLDER,
    GLOW_TIME_CHOICES,
    REPEAT_CHOICES,
    TALENT_TREE_CHOICES,
    listWhenChoices,
} from "../settings/settings.constants";
import { ANIMATION_TEXTS } from "./animation.section";
import type { AddonSettingsService, GlowPlace, Style, StyleOverride, When } from "../settings/settings.interface";
import { isGlowOnIcons } from "../tick/glow-types";
import { findTalentChoiceName, trimLabel } from "./talent-tree-names";
import type { StyleService } from "../settings/style.service";
import type { TextKey } from "../locale/texts.constants";
import { COLUMN, findCenteredX, type Column } from "./style-table.constants";
import type { StyleRow } from "./style-rows.service";

/** The parts of a look picked from a list. */
type ChosenPart = "sound" | "repeat" | "when" | "glowTime" | "animation" | "glowOn" | "talentTree";

/** The buttons of a row that open a list of choices. */
export interface ChoiceButtons {
    repeat: Button;
    when: Button;
    glowTime: Button;
    animation: Button;
    glowOn: Button;
    talentTree: Button;
}

/** The words of each place a glow can go (its Glow on), in the list's order, and short on its button; none chosen is Both. */
export const GLOW_ON_TEXTS: [place: GlowPlace, text: TextKey, short: TextKey][] = [
    ["both", "GLOW_ON_BOTH", "GLOW_ON_BOTH"],
    ["bars", "GLOW_ON_BARS", "GLOW_ON_BARS_SHORT"],
    ["icons", "GLOW_ON_ICONS", "GLOW_ON_ICONS_SHORT"],
];

/** The letters of a tree's name the Talent column's button has room for. */
const TALENT_LABEL_LENGTH = 8;

/** The words of each When. */
export const WHEN_TEXTS: { [when in When]: TextKey } = {
    always: "WHEN_ALWAYS",
    alwaysStart: "WHEN_ALWAYS_START",
    inCombat: "WHEN_IN_COMBAT",
    inCombatStart: "WHEN_IN_COMBAT_START",
    outOfCombat: "WHEN_OUT_OF_COMBAT",
    outOfCombatStart: "WHEN_OUT_OF_COMBAT_START",
    enemyTargeted: "WHEN_ENEMY_TARGETED",
    allyTargeted: "WHEN_ALLY_TARGETED",
    anyTargeted: "WHEN_ANY_TARGETED",
    townAlert: "WHEN_TOWN_ALERT",
};

/** The short names the When button shows, where the list's name is too long for it. */
const WHEN_SHORT_TEXTS: { [when in When]?: TextKey } = {
    inCombatStart: "WHEN_IN_COMBAT_START_SHORT",
    outOfCombatStart: "WHEN_OUT_OF_COMBAT_START_SHORT",
};

/** The gear of the message of a row, the game's own art; dim until the player changed something in it. */
const GEAR_TEXTURE = "Interface\\Buttons\\UI-OptionsButton";
const GEAR_SIZE = 20;
const GEAR_DIM_ALPHA = 0.45;

export class StyleChoicesService {
    private readonly messageWindow: MessageWindow;

    constructor(
        private readonly locale: AddonLocale,
        private readonly styles: StyleService,
        private readonly messages: MessagesService,
        private readonly settings: AddonSettingsService,
    ) {
        this.messageWindow = new MessageWindow(locale, styles, (row) => this.chooseColor(row, "messageColor"));
    }

    /** The list of sounds of a row; the one picked plays once as a preview. */
    connectSoundMenu(button: Button, getRow: () => StyleRow | undefined): void {
        const listSounds = () =>
            listSoundChoices(this.settings.get("customSoundFolders"), CUSTOM_SOUND_FOLDER).map((sound) => ({
                value: sound.key,
                label: sound.label,
            }));
        this.connectMenu(button, getRow, "sound", listSounds, (sound) => this.messages.playAlertSound(sound));
    }

    /** The other buttons of a row that open a list of choices. */
    createChoiceButtons(frame: Frame, getRow: () => StyleRow | undefined): ChoiceButtons {
        return {
            repeat: this.createChoiceButton(frame, COLUMN.repeat, 54, getRow, "repeat", () =>
                REPEAT_CHOICES.map((seconds) => ({ value: seconds, label: this.findRepeatText(seconds) })),
            ),
            when: this.createChoiceButton(frame, COLUMN.when, 104, getRow, "when", (row) =>
                listWhenChoices(row.reminderType).map((when) => ({ value: when, label: this.locale.getText(WHEN_TEXTS[when]) })),
            ),
            glowTime: this.createChoiceButton(frame, COLUMN.glowTime, 72, getRow, "glowTime", () =>
                GLOW_TIME_CHOICES.map((seconds) => ({ value: seconds, label: this.findGlowTimeText(seconds) })),
            ),
            animation: this.createChoiceButton(frame, COLUMN.animation, 124, getRow, "animation", () =>
                ANIMATION_CHOICES.map((animation) => ({ value: animation, label: this.locale.getText(ANIMATION_TEXTS[animation]) })),
            ),
            glowOn: this.createChoiceButton(frame, COLUMN.glowOn, 64, getRow, "glowOn", () =>
                GLOW_ON_TEXTS.map(([place, text]) => ({ value: place, label: this.locale.getText(text) })),
            ),
            talentTree: this.createChoiceButton(frame, COLUMN.talentTree, 68, getRow, "talentTree", () =>
                TALENT_TREE_CHOICES.map((tree) => ({ value: tree, label: findTalentChoiceName(tree, this.locale) })),
            ),
        };
    }

    /** What the choice buttons of a row show. */
    fillChoices(buttons: ChoiceButtons, row: StyleRow): void {
        const style = this.styles.getStyle(row.reminderType, row.spellId);
        buttons.repeat.SetText(this.findRepeatText(style.repeat));
        // A long name in the list; the button shows a short one
        buttons.when.SetText(this.locale.getText(WHEN_SHORT_TEXTS[style.when] ?? WHEN_TEXTS[style.when]));
        buttons.glowTime.SetText(this.findGlowTimeText(style.glowTime));
        buttons.animation.SetText(this.locale.getText(ANIMATION_TEXTS[style.animation]));
        const place = style.glowOn ?? "both";
        buttons.glowOn.SetText(this.locale.getText(GLOW_ON_TEXTS.find(([each]) => each === place)![2]));
        // The list names each tree in full; the narrow button cuts a long name short
        buttons.talentTree.SetText(trimLabel(findTalentChoiceName(style.talentTree, this.locale), TALENT_LABEL_LENGTH));
    }

    /** The Glow on of a row shows in the Advanced view, on a row of a type that can glow on the icons at all. */
    showGlowOn(button: Button, row: StyleRow, isAdvanced: boolean): void {
        button.SetShown(isAdvanced && isGlowOnIcons(row.reminderType));
    }

    private createChoiceButton<Part extends ChosenPart>(
        frame: Frame,
        column: Column,
        width: number,
        getRow: () => StyleRow | undefined,
        part: Part,
        listValues: (row: StyleRow) => { value: Style[Part]; label: string }[],
    ): Button {
        const button = CreateFrame("Button", undefined, frame, "UIPanelButtonTemplate");
        button.SetSize(width, 24);
        button.SetPoint("LEFT", frame, "LEFT", findCenteredX(column, width), 0);
        this.connectMenu(button, getRow, part, listValues);
        return button;
    }

    /** The row is read as the list opens: the choices stay with it, whatever the table shows by the time one is picked. */
    private connectMenu<Part extends ChosenPart>(
        button: Button,
        getRow: () => StyleRow | undefined,
        part: Part,
        listValues: (row: StyleRow) => { value: Style[Part]; label: string }[],
        reactToChoice?: (value: Style[Part]) => void,
    ): void {
        connectChoiceMenu(button, () => {
            const row = getRow();
            if (row === undefined) return [];
            return listValues(row).map(({ value, label }) => ({
                label,
                isChosen: () => this.styles.getStyle(row.reminderType, row.spellId)[part] === value,
                choose: () => {
                    this.styles.changeStyle(row.reminderType, row.spellId, { [part]: value } as StyleOverride);
                    reactToChoice?.(value);
                },
            }));
        });
    }

    /** The words of a repeat: Off, or every so many seconds. */
    findRepeatText(seconds: number): string {
        return seconds === 0 ? this.locale.getText("REPEAT_OFF") : string.format(this.locale.getText("REPEAT_SECONDS"), seconds);
    }

    /** The words of a glow time: Until done, or so many seconds. */
    findGlowTimeText(seconds: number): string {
        return seconds === 0 ? this.locale.getText("GLOW_UNTIL_DONE") : string.format(this.locale.getText("REPEAT_SECONDS"), seconds);
    }

    /** The gear of a row: it opens the small window of its message. */
    createMessageGear(frame: Frame, getRow: () => StyleRow | undefined): Button {
        const gear = CreateFrame("Button", undefined, frame);
        gear.SetSize(GEAR_SIZE, GEAR_SIZE);
        gear.SetPoint("LEFT", frame, "LEFT", findCenteredX(COLUMN.messageLook, GEAR_SIZE), 0);
        gear.SetNormalTexture(GEAR_TEXTURE);
        gear.SetScript("OnClick", () => {
            const row = getRow();
            if (row !== undefined) this.messageWindow.open(row);
        });
        return gear;
    }

    /** Only in the Advanced view; dim until something was changed in it. */
    fillMessageGear(gear: Button, row: StyleRow, isAdvanced: boolean): void {
        gear.SetShown(isAdvanced);
        const override = this.styles.getOverride(row.reminderType, row.spellId);
        gear.SetAlpha(
            (["messageTextChoice", "messageText", "messageColor", "messageShowFor"] as const).some((part) => override[part] !== undefined)
                ? 1
                : GEAR_DIM_ALPHA,
        );
    }

    @OnEvent("setting.changed")
    refreshMessageWindow(): void {
        this.messageWindow.refresh();
    }

    /** The game's color picker; every move of it changes the color, and cancelling puts the old one back. */
    chooseColor(row: StyleRow, part: "color" | "messageColor" = "color"): void {
        const picker = ColorPickerFrame;
        if (picker.SetupColorPickerAndShow === undefined) {
            this.messages.say(this.locale.getText("NO_COLOR_PICKER"));
            return;
        }
        const style = this.styles.getStyle(row.reminderType, row.spellId);
        const old = part === "color" ? style.color : style.messageColor;
        const [r, g, b] = old ?? style.color;
        picker.SetupColorPickerAndShow({
            r,
            g,
            b,
            hasOpacity: false,
            swatchFunc: () => {
                const [pickedR, pickedG, pickedB] = picker.GetColorRGB();
                this.styles.changeStyle(row.reminderType, row.spellId, { [part]: [pickedR, pickedG, pickedB] });
            },
            cancelFunc: () =>
                old !== undefined
                    ? this.styles.changeStyle(row.reminderType, row.spellId, { [part]: old })
                    : this.styles.resetPart(row.reminderType, row.spellId, part),
        });
    }
}

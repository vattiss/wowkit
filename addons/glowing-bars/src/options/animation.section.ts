// What a circling glow does on a round button (Forever's gamepad bars, another addon's round buttons), where it cannot
// circle: breathe, or stand still; and which buttons get the round glow (the round ones, with ConsolePort's crossbar
// buttons, or every one). How each glow moves is the table's (its Animation column).

import type { GlowAnimation } from "@wowkit/wow";
import type { AddonLocale } from "../locale/locale.interface";
import type { TextKey } from "../locale/texts.constants";
import { ROUND_GLOW_CHOICES } from "../settings/round-glow";
import type { AddonSettings, AddonSettingsService, RoundGlowOn } from "../settings/settings.interface";
import type { ControlsService, OptionsTab } from "@wowkit/ui";

/** The words of each style (the table's Animation column says them too). */
export const ANIMATION_TEXTS: { [style in GlowAnimation]: TextKey } = {
    circling: "ANIMATION_CIRCLING",
    clean: "ANIMATION_CLEAN",
    circlingClassic: "ANIMATION_CIRCLING_CLASSIC",
    circlingOriginal: "ANIMATION_CIRCLING_ORIGINAL",
    breathing: "ANIMATION_BREATHING",
    breathingClean: "ANIMATION_BREATHING_CLEAN",
    breathingClassic: "ANIMATION_BREATHING_CLASSIC",
    breathingOriginal: "ANIMATION_BREATHING_ORIGINAL",
    none: "ANIMATION_NONE",
    noneClean: "ANIMATION_NONE_CLEAN",
    noneClassic: "ANIMATION_NONE_CLASSIC",
    noneOriginal: "ANIMATION_NONE_ORIGINAL",
};

/** The words of the round buttons' choices: their ring is none of the looks. */
const ROUND_TEXTS: { [style in GlowAnimation]?: TextKey } = {
    breathing: "ANIMATION_ROUND_BREATHING",
    none: "ANIMATION_ROUND_NONE",
};

/** The words of the choices of which buttons get the round glow. */
const ROUND_GLOW_TEXTS: { [choice in RoundGlowOn]: TextKey } = {
    round: "ROUND_GLOW_ROUND",
    consolePort: "ROUND_GLOW_CONSOLEPORT",
    all: "ROUND_GLOW_ALL",
};

export class AnimationSection {
    constructor(
        private readonly locale: AddonLocale,
        private readonly settings: AddonSettingsService,
        private readonly controls: ControlsService<AddonSettings>,
    ) {}

    addAnimationSection(tab: OptionsTab): void {
        // A round button has no animation around it
        const styles: GlowAnimation[] = ["breathing", "none"];
        const key = "roundAnimation";
        this.controls.addDropdown(
            tab,
            key,
            this.locale.getText("OPT_ROUND_ANIMATION"),
            this.locale.getText("TIP_ROUND_ANIMATION"),
            this.settings.getDefault(key),
            () => this.settings.get(key),
            (value) =>
                this.settings.change(
                    key,
                    styles.includes(value as GlowAnimation) ? (value as GlowAnimation) : this.settings.getDefault(key),
                ),
            () => styles.map((style): [string, string] => [style, this.locale.getText(ROUND_TEXTS[style] ?? ANIMATION_TEXTS[style])]),
            false,
        );
        this.addRoundGlowOn(tab);
    }

    /** Which buttons get the round glow: the round ones, with ConsolePort's crossbar buttons, or every one. */
    private addRoundGlowOn(tab: OptionsTab): void {
        const key = "roundGlowOn";
        this.controls.addDropdown(
            tab,
            key,
            this.locale.getText("OPT_ROUND_GLOW_ON"),
            this.locale.getText("TIP_ROUND_GLOW_ON"),
            this.settings.getDefault(key),
            () => this.settings.get(key),
            (value) => {
                const choice = ROUND_GLOW_CHOICES.find((listChoice) => listChoice === value);
                this.settings.change(key, choice ?? this.settings.getDefault(key));
            },
            () => ROUND_GLOW_CHOICES.map((choice): [string, string] => [choice, this.locale.getText(ROUND_GLOW_TEXTS[choice])]),
            true,
        );
    }
}

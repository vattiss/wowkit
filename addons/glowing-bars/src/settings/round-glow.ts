// The settings of the round buttons: what a circling glow does on them, and which buttons get the round glow.
import type { AddonSettings, RoundGlowOn } from "./settings.interface";

/** The choices of which buttons get the round glow, in the order of the list. */
export const ROUND_GLOW_CHOICES: RoundGlowOn[] = ["round", "consolePort", "all"];

/** A choice no longer known (or circling, which a round button cannot do) is the default again. */
export function repairRoundGlow(values: AddonSettings, defaults: AddonSettings): void {
    if (!["breathing", "none"].includes(values.roundAnimation)) values.roundAnimation = defaults.roundAnimation;
    if (!ROUND_GLOW_CHOICES.includes(values.roundGlowOn)) values.roundGlowOn = defaults.roundGlowOn;
}

// The Note of a rule set in the rules window: what to know of it, the most important first. More in-combat conditions than
// a glow can take is an error; a buff the Cooldown Manager can't tell in a fight says where it stands there (with Turn on
// where it needs full access); a rule set the game lights in a fight can only fade there.
import type { CooldownViewerService, SpellsService } from "@wowkit/wow";
import type { AddonLocale } from "../locale/locale.interface";
import type { AddonSettingsService } from "../settings/settings.interface";
import { MAX_GATES } from "../glows/hidden-gates";
import { isGameDecided } from "../glows/proc-rows-evaluate";
import type { ProcRuleSet } from "../glows/proc-rows.interface";
import { CDM_TEXTS, findCdmStatus } from "./proc-rule-cdm";

/** A rule set's note: its words, a tip with more, and whether it warns (the warning icon goes before it). */
export interface RuleSetNote {
    text: string;
    tip?: string;
    isWarning: boolean;
    /** The Cooldown Manager would track the buff with full access: Turn on gives it. */
    hasTurnOn?: boolean;
}

/** What the notes need of the game. */
export interface NoteGame {
    locale: AddonLocale;
    spells: SpellsService;
    viewer: CooldownViewerService;
    settings: AddonSettingsService;
}

/** The note of the rule set; none when there is nothing to know. */
export function findRuleSetNote(ruleSet: ProcRuleSet, game: NoteGame): RuleSetNote | undefined {
    const { locale } = game;
    const gates = ruleSet.conditions.filter((condition) => isGameDecided(condition)).length;
    if (gates > MAX_GATES) return { text: locale.getText("NOTE_TOO_MANY_IN_COMBAT"), isWarning: true };
    for (const { type: asked, value } of ruleSet.conditions) {
        if ((asked !== "buff" && asked !== "buffStacks") || value === undefined) continue;
        const status = findCdmStatus(value, game.spells, game.viewer, game.settings);
        if (status === "tracked") continue;
        const texts = CDM_TEXTS[status];
        const text = string.format(locale.getText("NOTE_CDM"), `${texts.color}${locale.getText(texts.label)}|r`);
        return { text, tip: locale.getText(texts.tip), isWarning: status !== "reload", hasTurnOn: status === "byHand" ? true : undefined };
    }
    return gates > 0 ? { text: locale.getText("NOTE_FADE_ONLY"), tip: locale.getText("TIP_FADE_ONLY"), isWarning: false } : undefined;
}

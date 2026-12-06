// The words of the proc rules: what a condition says ("Buff up: Holy Shield", "Heating Up: 3 or more stacks", "My health
// below 35%"), what a rule set says ("Buff up: Holy Shield AND not In range"), and the names of the types and the values the
// editor offers (each creature type, role and talent tree). A condition the game decides in a fight is written with its
// compare, NOT turning it round ("not below 3 stacks" is "3 or more stacks"), the numbers always in.
import type { SpellsService } from "@wowkit/wow";
import { findTreeName } from "./talent-tree-names";
import type { AddonLocale } from "../locale/locale.interface";
import type { TextKey } from "../locale/texts.constants";
import { CREATURE_TYPES, GROUP_ROLES } from "../glows/proc-rules.constants";
import { findRuleStacks, PERCENT_TYPES, type ProcConditionType, type ProcRule } from "../glows/proc-rules.interface";
import type { ProcCondition, ProcRuleSet } from "../glows/proc-rows.interface";

/** The name of each type, in the editor's type box and before its value in the words. */
const TYPE_TEXTS: { [conditionType in ProcConditionType]: TextKey } = {
    usable: "COND_USABLE",
    buff: "COND_BUFF",
    targetType: "COND_TARGET_TYPE",
    afterBlock: "COND_AFTER_BLOCK",
    afterDodge: "COND_AFTER_DODGE",
    afterParry: "COND_AFTER_PARRY",
    targetDodged: "COND_TARGET_DODGED",
    free: "COND_FREE",
    instant: "COND_INSTANT",
    inRange: "COND_IN_RANGE",
    targetHealth: "COND_TARGET_HEALTH",
    myHealth: "COND_MY_HEALTH",
    myMana: "COND_MY_MANA",
    buffStacks: "COND_BUFF_STACKS",
    myRole: "COND_ROLE",
    myTree: "COND_TREE",
    myStance: "COND_MY_STANCE",
    spellReady: "COND_SPELL_READY",
    comboPoints: "COND_COMBO_POINTS",
};

/** The creature types a condition can ask for, in the order of the list, with their words. */
export const CREATURE_TEXTS: [creatureType: number, text: TextKey][] = [
    [CREATURE_TYPES.Undead, "CREATURE_UNDEAD"],
    [CREATURE_TYPES.Demon, "CREATURE_DEMON"],
    [CREATURE_TYPES.Beast, "CREATURE_BEAST"],
    [CREATURE_TYPES.Dragonkin, "CREATURE_DRAGONKIN"],
    [CREATURE_TYPES.Elemental, "CREATURE_ELEMENTAL"],
    [CREATURE_TYPES.Giant, "CREATURE_GIANT"],
    [CREATURE_TYPES.Humanoid, "CREATURE_HUMANOID"],
    [CREATURE_TYPES.Mechanical, "CREATURE_MECHANICAL"],
];

/** The roles a condition can ask for, in the order of the list, with their words. */
export const ROLE_TEXTS: [role: number, text: TextKey][] = [
    [GROUP_ROLES.Tank, "ROLE_TANK"],
    [GROUP_ROLES.Healer, "ROLE_HEALER"],
    [GROUP_ROLES.Damage, "ROLE_DAMAGE"],
];

/** The name of the type ("My health", "Buff stacks"). */
export function describeType(conditionType: ProcConditionType, locale: AddonLocale): string {
    return locale.getText(TYPE_TEXTS[conditionType]);
}

/** The types saved as "at least" (NOT: below); a percent is saved as "below". */
const AT_LEAST_TYPES: ProcConditionType[] = ["buffStacks", "comboPoints"];

/** Is the type saved as "at least", so that NOT makes it "below"? */
export function isSavedAtLeast(conditionType: ProcConditionType): boolean {
    return AT_LEAST_TYPES.includes(conditionType);
}

/** Is the condition one of "at least" (stacks, combo points: as saved; a percent: turned round by NOT)? */
export function isAtLeast(condition: ProcCondition): boolean {
    return isSavedAtLeast(condition.type) !== (condition.isNot === true);
}

/** The words of a value of the type: a creature type's, a role's or a tree's; a spell's label for the others. */
export function describeValue(
    conditionType: ProcConditionType,
    value: number | undefined,
    locale: AddonLocale,
    spells: SpellsService,
): string {
    if (conditionType === "myTree") return findTreeName(value, locale);
    const listed = conditionType === "targetType" ? CREATURE_TEXTS : conditionType === "myRole" ? ROLE_TEXTS : undefined;
    if (listed !== undefined) {
        const text = listed.find(([listValue]) => listValue === value)?.[1];
        return text !== undefined ? locale.getText(text) : "?";
    }
    return value !== undefined ? (spells.getSpellLabel(value) ?? string.format("%d", value)) : "?";
}

/** What a rule's condition says: its kind, with its buff (and stacks), creature type, role, talent tree or percent. */
export function describeCondition(rule: ProcRule, locale: AddonLocale, spells: SpellsService): string {
    return describeProcCondition({ type: rule.kind, value: rule.value, stacks: findRuleStacks(rule) }, locale, spells);
}

/** What a condition of a proc row says (as describeCondition): "not" in front of a negated one, a compare turned round. */
export function describeProcCondition(condition: ProcCondition, locale: AddonLocale, spells: SpellsService): string {
    const { type: asked, value } = condition;
    if (isSavedAtLeast(asked) || PERCENT_TYPES.includes(asked)) return describeCompared(condition, locale, spells);
    const name = describeType(asked, locale);
    const words =
        asked === "buff" || asked === "myStance" || asked === "spellReady" || VALUED_BY_LIST.includes(asked)
            ? string.format("%s: %s", name, describeValue(asked, value, locale, spells))
            : name;
    return condition.isNot === true ? string.format(locale.getText("RULE_SET_NOT"), words) : words;
}

/** The types whose value is picked from a list of words. */
const VALUED_BY_LIST: ProcConditionType[] = ["targetType", "myRole", "myTree"];

/**
 * A condition with a number, its compare written out: "Heating Up: below 3 stacks (0–2)", "My health 35% or more", "Combo
 * points: 5 or more".
 */
function describeCompared(condition: ProcCondition, locale: AddonLocale, spells: SpellsService): string {
    const isAtLeastAsked = isAtLeast(condition);
    if (condition.type === "comboPoints") {
        const text = isAtLeastAsked ? "COMBO_AT_LEAST" : "COMBO_BELOW";
        return string.format(locale.getText(text), describeType(condition.type, locale), condition.value ?? 1);
    }
    if (condition.type !== "buffStacks") {
        const text = isAtLeastAsked ? "PERCENT_AT_LEAST" : "PERCENT_BELOW";
        return string.format(locale.getText(text), describeType(condition.type, locale), condition.value ?? 0);
    }
    const buff = describeValue("buff", condition.value, locale, spells);
    const stacks = math.max(1, math.floor(condition.stacks ?? 1));
    if (isAtLeastAsked) return string.format(locale.getText("STACKS_AT_LEAST"), buff, stacks);
    const range = stacks > 1 ? string.format("0–%d", stacks - 1) : "0";
    return string.format(locale.getText("STACKS_BELOW"), buff, stacks, range);
}

/** What a rule set says: its conditions, AND between them ("Buff up: Shadow Trance AND not In range"). */
export function describeRuleSet(ruleSet: ProcRuleSet, locale: AddonLocale, spells: SpellsService): string {
    const words = ruleSet.conditions.map((condition) => describeProcCondition(condition, locale, spells));
    return words.join(locale.getText("RULE_SET_AND"));
}

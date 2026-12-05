// The words of the proc rules in the table: what a rule's condition says ("Buff up: Holy Shield", "Target: Undead"), what a
// proc row's rule set says ("Buff up: Holy Shield AND not In range"), and the conditions the add row offers, each creature type, role and talent tree a choice of its own.
import type { SpellsService } from "@wowkit/wow";
import { findTreeName } from "./talent-tree-names";
import type { AddonLocale } from "../locale/locale.interface";
import type { TextKey } from "../locale/texts.constants";
import { CREATURE_TYPES, GROUP_ROLES } from "../glows/proc-rules.constants";
import { findRuleStacks, PERCENT_TYPES, type ProcConditionType, type ProcRule } from "../glows/proc-rules.interface";
import type { ProcCondition, ProcRuleSet } from "../glows/proc-rows.interface";

/** The words of each kind; a creature type's are "Target: <type>", a role's "My role: <role>". */
const KIND_TEXTS: { [kind in ProcConditionType]: TextKey } = {
    usable: "COND_USABLE",
    buff: "COND_BUFF",
    targetType: "COND_TARGET",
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
    myRole: "COND_MY_ROLE",
    myTree: "COND_MY_TREE",
    myStance: "COND_MY_STANCE",
};

/** The creature types a rule can ask for, in the order of the list, with their words. */
const CREATURE_TEXTS: [creatureType: number, text: TextKey][] = [
    [CREATURE_TYPES.Undead, "CREATURE_UNDEAD"],
    [CREATURE_TYPES.Demon, "CREATURE_DEMON"],
    [CREATURE_TYPES.Beast, "CREATURE_BEAST"],
    [CREATURE_TYPES.Dragonkin, "CREATURE_DRAGONKIN"],
    [CREATURE_TYPES.Elemental, "CREATURE_ELEMENTAL"],
    [CREATURE_TYPES.Giant, "CREATURE_GIANT"],
    [CREATURE_TYPES.Humanoid, "CREATURE_HUMANOID"],
    [CREATURE_TYPES.Mechanical, "CREATURE_MECHANICAL"],
];

/** The roles a rule can ask for, in the order of the list, with their words. */
const ROLE_TEXTS: [role: number, text: TextKey][] = [
    [GROUP_ROLES.Tank, "ROLE_TANK"],
    [GROUP_ROLES.Healer, "ROLE_HEALER"],
    [GROUP_ROLES.Damage, "ROLE_DAMAGE"],
];

/** A condition the add row offers: its kind, and the creature type for a target's, the role for a role's, the tree for a tree's. */
export interface ConditionChoice {
    kind: ProcConditionType;
    creatureType?: number;
    role?: number;
    tree?: number;
}

/** The conditions of the add row, in its list's order. */
export const CONDITION_CHOICES: ConditionChoice[] = [
    { kind: "usable" },
    { kind: "buff" },
    ...CREATURE_TEXTS.map(([creatureType]) => ({ kind: "targetType" as const, creatureType })),
    { kind: "afterBlock" },
    { kind: "afterDodge" },
    { kind: "afterParry" },
    { kind: "targetDodged" },
    { kind: "free" },
    { kind: "instant" },
    { kind: "inRange" },
    { kind: "targetHealth" },
    { kind: "myHealth" },
    { kind: "myMana" },
    { kind: "buffStacks" },
    ...ROLE_TEXTS.map(([role]) => ({ kind: "myRole" as const, role })),
    ...[1, 2, 3].map((tree) => ({ kind: "myTree" as const, tree })),
];

/** The words of a condition of the add row's list. */
export function describeChoice(choice: ConditionChoice, locale: AddonLocale): string {
    if (choice.kind === "myTree") return string.format(locale.getText("COND_MY_TREE"), findTreeName(choice.tree, locale));
    if (choice.kind === "myRole") {
        const role = ROLE_TEXTS.find(([listRole]) => listRole === choice.role)?.[1];
        return string.format(locale.getText("COND_MY_ROLE"), role !== undefined ? locale.getText(role) : "?");
    }
    if (choice.kind !== "targetType") return locale.getText(KIND_TEXTS[choice.kind]);
    const creature = CREATURE_TEXTS.find(([creatureType]) => creatureType === choice.creatureType)?.[1];
    return string.format(locale.getText("COND_TARGET"), creature !== undefined ? locale.getText(creature) : "?");
}

/** What a rule's condition says: its kind, with its buff (and stacks), creature type, role, talent tree or percent. */
export function describeCondition(rule: ProcRule, locale: AddonLocale, spells: SpellsService): string {
    return describeProcCondition({ type: rule.kind, value: rule.value, stacks: findRuleStacks(rule) }, locale, spells);
}

/** What a condition of a proc row says (as describeCondition), "not" in front of a negated one. */
export function describeProcCondition(condition: ProcCondition, locale: AddonLocale, spells: SpellsService): string {
    const words = describeAsked(condition, locale, spells);
    return condition.isNot === true ? string.format(locale.getText("RULE_SET_NOT"), words) : words;
}

function describeAsked(condition: ProcCondition, locale: AddonLocale, spells: SpellsService): string {
    const { type: asked, value } = condition;
    if (asked === "targetType") return describeChoice({ kind: asked, creatureType: value }, locale);
    if (asked === "myRole") return describeChoice({ kind: asked, role: value }, locale);
    if (asked === "myTree") return describeChoice({ kind: asked, tree: value }, locale);
    const words = locale.getText(KIND_TEXTS[asked]);
    const spell = value !== undefined ? (spells.getSpellLabel(value) ?? string.format("%d", value)) : "?";
    if (asked === "buff" || asked === "myStance") return `${words}: ${spell}`;
    if (asked === "buffStacks") return string.format("%s: %s, %d", words, spell, math.max(1, math.floor(condition.stacks ?? 1)));
    if (PERCENT_TYPES.includes(asked)) return string.format("%s %d%%", words, value ?? 0);
    return words;
}

/** What a rule set says: its conditions, AND between them ("Buff up: Shadow Trance AND not In range"). */
export function describeRuleSet(ruleSet: ProcRuleSet, locale: AddonLocale, spells: SpellsService): string {
    const words = ruleSet.conditions.map((condition) => describeProcCondition(condition, locale, spells));
    return words.join(locale.getText("RULE_SET_AND"));
}

// The words of the proc rules in the table: what a rule's condition says ("Buff up: Holy Shield", "Target: Undead"), and the
// conditions the add row offers, each creature type, role and talent tree a choice of its own.
import type { SpellsService } from "@wowkit/wow";
import type { AddonLocale } from "../locale/locale.interface";
import type { TextKey } from "../locale/texts.constants";
import { CREATURE_TYPES, GROUP_ROLES } from "../glows/proc-rules.constants";
import { findRuleStacks, type ProcConditionKind, type ProcRule } from "../glows/proc-rules.interface";

/** The words of each kind; a creature type's are "Target: <type>", a role's "My role: <role>". */
const KIND_TEXTS: { [kind in ProcConditionKind]: TextKey } = {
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
    buffStacks: "COND_BUFF_STACKS",
    myRole: "COND_MY_ROLE",
    myTree: "COND_MY_TREE",
};

/** Each class's three talent trees, in the client's order (the game's own names, English as the addon). */
const TREE_NAMES: { [classToken: string]: [string, string, string] | undefined } = {
    WARRIOR: ["Arms", "Fury", "Protection"],
    PALADIN: ["Holy", "Protection", "Retribution"],
    HUNTER: ["Beast Mastery", "Marksmanship", "Survival"],
    ROGUE: ["Assassination", "Combat", "Subtlety"],
    PRIEST: ["Discipline", "Holy", "Shadow"],
    SHAMAN: ["Elemental", "Enhancement", "Restoration"],
    MAGE: ["Arcane", "Fire", "Frost"],
    WARLOCK: ["Affliction", "Demonology", "Destruction"],
    DRUID: ["Balance", "Feral Combat", "Restoration"],
};
const TREE_TEXTS: TextKey[] = ["TREE_1", "TREE_2", "TREE_3"];

/** The name of the player's class's tree by its place (1 to 3); "Tree 2" for a class not on the list. */
function findTreeName(tree: number | undefined, locale: AddonLocale): string {
    if (tree === undefined || tree < 1 || tree > 3) return "?";
    const [, classToken] = UnitClass("player");
    return TREE_NAMES[classToken ?? ""]?.[tree - 1] ?? locale.getText(TREE_TEXTS[tree - 1]!);
}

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
    kind: ProcConditionKind;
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
    if (rule.kind === "targetType") return describeChoice({ kind: rule.kind, creatureType: rule.value }, locale);
    if (rule.kind === "myRole") return describeChoice({ kind: rule.kind, role: rule.value }, locale);
    if (rule.kind === "myTree") return describeChoice({ kind: rule.kind, tree: rule.value }, locale);
    const words = locale.getText(KIND_TEXTS[rule.kind]);
    const buff = rule.value !== undefined ? (spells.getSpellLabel(rule.value) ?? string.format("%d", rule.value)) : "?";
    if (rule.kind === "buff") return `${words}: ${buff}`;
    if (rule.kind === "buffStacks") return string.format("%s: %s, %d", words, buff, findRuleStacks(rule));
    if (rule.kind === "targetHealth" || rule.kind === "myHealth") return string.format("%s %d%%", words, rule.value ?? 0);
    return words;
}

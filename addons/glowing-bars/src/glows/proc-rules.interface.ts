// The rules of the procs (beta, behind "Use advanced proc rules"): each rule is a spell and one condition; a spell with
// several rules glows by the first priority at which one of them holds (the same number counts equally, the lowest is
// asked first), and that rule's result and group decide whether it glows and with which row's look.

/**
 * What a rule asks:
 * - usable: the game says the spell can be cast now (Execute below 20%, Victory Rush after a kill)
 * - buff: a buff (`value`, its spell ID) is on the player, by its aura or its icon in the Cooldown Manager
 * - targetType: a living enemy of a creature type (`value`, the game's ID: 3 Demon, 6 Undead) is targeted, and the spell is
 *   usable
 * - afterBlock / afterDodge / afterParry: the player blocked, dodged or parried in the last few seconds
 * - targetDodged: the target dodged the warrior (Forever's combo point)
 * - free / instant: the spell costs nothing, or casts at once, now
 * - inRange: the game says the target is in the spell's range (Feral Charge out of its dead zone); no target, or no answer
 *   from the game, is out of range, so it never glows by a guess
 * - targetHealth / myHealth: the target's or the player's health is at or below `value` percent (only the game knows: a glow
 *   it fades, see the services of the low health)
 * - myMana: the player's mana is at or below `value` percent (only the game knows, as the health); never for a class with no
 *   mana (a warrior, a rogue)
 * - buffStacks: a buff (`value`) is on the player with at least `stacks` stacks; in a fight its icon in the Cooldown Manager
 *   tells, and the game alone compares the number (see HiddenRulesService)
 * - myRole: the player's role in the group (`value`, see GROUP_ROLES: 1 Tank, 2 Healer, 3 Damage), as the group finder or
 *   the raid assigned it; none assigned (solo, or a group that set none) holds for no role
 * - myTree: the talent tree with the most of the player's points (`value`, 1 to 3 in the class's order: a paladin's Holy,
 *   Protection, Retribution); with no points spent, none
 * - myStance: the player's stance or form is this one (`value`, its spell ID: a warrior's Defensive Stance 71); none
 *   (a druid in caster form, a class with no stances) holds for none, and a stance bar the game hides tells nothing
 * - spellReady: a spell (`value`) is off its cooldown (the global one aside), by the addon's tracker: the game hides
 *   cooldowns in a fight. Of another spell: the row's own glows only while it is ready anyway
 * - comboPoints: the player has at least `value` combo points; NOT, fewer (the game tells them in a fight too)
 */
export type ProcConditionType =
    | "usable"
    | "buff"
    | "targetType"
    | "afterBlock"
    | "afterDodge"
    | "afterParry"
    | "targetDodged"
    | "free"
    | "instant"
    | "inRange"
    | "targetHealth"
    | "myHealth"
    | "myMana"
    | "buffStacks"
    | "myRole"
    | "myTree"
    | "myStance"
    | "spellReady"
    | "comboPoints";

/** Every condition type, for the ones read back from the saved settings. */
export const PROC_CONDITION_TYPES: ProcConditionType[] = [
    "usable",
    "buff",
    "targetType",
    "afterBlock",
    "afterDodge",
    "afterParry",
    "targetDodged",
    "free",
    "instant",
    "inRange",
    "targetHealth",
    "myHealth",
    "myMana",
    "buffStacks",
    "myRole",
    "myTree",
    "myStance",
    "spellReady",
    "comboPoints",
];

export type ProcRuleResult = "glow" | "noGlow";

export interface ProcRule {
    spellId: number;
    kind: ProcConditionType;
    /** The buff's spell ID, the creature type's ID, or the health or mana percent, for the kinds that take one. */
    value?: number;
    /** The stacks a buffStacks rule's buff needs, at least. */
    stacks?: number;
    result: ProcRuleResult;
    /** 1 is asked first; rules of the same number count equally. */
    priority: number;
    /** The row of the Procs tab whose look the glow takes: none, the spell's own; else "<spell> (<group>)". */
    group?: string;
    /** A rule of the player's switched off (a built-in one is switched off by its key, see disabledProcRules). */
    isOff?: boolean;
}

/** A rule of the addon's: switched off by the player by its key, never changed. */
export interface BuiltInProcRule extends ProcRule {
    /**
     * Where the game hides the target's type, the spell's range check stands in (it says no to a target the spell cannot hit):
     * only for a spell that hits nothing else (Exorcism).
     */
    isRangeFallback?: boolean;
    /**
     * A buff rule whose buff may also be told by the addon's memory of it (cast, or seen before a fight hid it), as a rule
     * of the player's is: a long buff a fight must not seem to end (Righteous Fury).
     */
    isBuffRemembered?: boolean;
    /** A rule of the player's, as the engine lists it (its buff may also be told by the addon's memory of a cast). */
    isOwn?: boolean;
    /** The switch of its group's row, as the engine lists it (see buildGroupSwitchKey); none for a rule of no group. */
    switchKey?: string;
}

/**
 * The kinds whose answer only the game may know (a glow it fades, or one it lets through): the engine of the ticks leaves
 * them to their own services, and their glow can only light, with no sound, repeat or glow time.
 */
export const HIDDEN_TYPES: ProcConditionType[] = ["targetHealth", "myHealth", "myMana", "buffStacks"];

/** What a row on an item may ask: nothing of a spell (its range, cost, cast time, being usable), nor of a fight's events. */
export const ITEM_CONDITION_TYPES: ProcConditionType[] = [
    "myHealth",
    "myMana",
    "buff",
    "buffStacks",
    "myRole",
    "myStance",
    "myTree",
    "comboPoints",
    "spellReady",
];

/** The kinds on the health or the mana: their value is a percent. */
export const PERCENT_TYPES: ProcConditionType[] = ["targetHealth", "myHealth", "myMana"];

/** The kinds that take a value, and the ones that take none. */
export const VALUE_TYPES: ProcConditionType[] = [
    "buff",
    "targetType",
    "targetHealth",
    "myHealth",
    "myMana",
    "buffStacks",
    "myRole",
    "myTree",
    "myStance",
    "comboPoints",
    "spellReady",
];

/** The stacks a rule needs: at least 1. */
export function findRuleStacks(rule: ProcRule): number {
    return math.max(1, math.floor(rule.stacks ?? 1));
}

/**
 * The group of a rule of a hidden kind: always one (its glow can do less than the spell's row), by default its condition
 * ("my health below 35%", "my mana below 20%", "3 stacks").
 */
export function findGlowOnlyGroup(rule: ProcRule): string {
    if (rule.group !== undefined && rule.group !== "") return rule.group;
    if (rule.kind === "buffStacks") return string.format("%d stacks", findRuleStacks(rule));
    const subject = rule.kind === "myMana" ? "my mana" : rule.kind === "myHealth" ? "my health" : "target health";
    return string.format("%s below %d%%", subject, rule.value ?? 0);
}

/**
 * The key of the switch of a group's row on the Procs tab, in the per-spell switches, by the spell's name ("group:Revenge:dodge"):
 * the rules of every rank of a spell with one group share it.
 */
export function buildGroupSwitchKey(spellName: string, group: string): string {
    return `group:${spellName}:${group}`;
}

/** The key a built-in rule is switched off by: its spell, its kind and its value ("20271:targetType:6"). */
export function buildProcRuleKey(rule: ProcRule): string {
    return rule.value !== undefined ? `${rule.spellId}:${rule.kind}:${rule.value}` : `${rule.spellId}:${rule.kind}`;
}

/** A rule the player added keeps only what a rule has: the engine's own fields are not theirs to set. */
export function repairProcRules(rules: unknown): ProcRule[] {
    if (type(rules) !== "table") return [];
    const repaired: ProcRule[] = [];
    for (const rule of rules as ProcRule[]) {
        if (type(rule) !== "table" || tonumber(rule.spellId) === undefined || !PROC_CONDITION_TYPES.includes(rule.kind)) continue;
        repaired.push({
            spellId: tonumber(rule.spellId)!,
            kind: rule.kind,
            value: tonumber(rule.value),
            stacks: rule.kind === "buffStacks" ? tonumber(rule.stacks) : undefined,
            result: rule.result === "noGlow" ? "noGlow" : "glow",
            priority: math.max(1, math.floor(tonumber(rule.priority) ?? 1)),
            group: type(rule.group) === "string" && rule.group !== "" ? rule.group : undefined,
            isOff: rule.isOff === true ? true : undefined,
        });
    }
    return repaired;
}

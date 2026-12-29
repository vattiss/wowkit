// What a rule set of a proc row says now (see proc-rows.interface.ts): plain logic, no game calls. A readable condition
// answers yes, no or unknown (the game hides it, and nothing else tells); NOT turns yes and no round and leaves unknown as
// it is. The conditions only the game may know in a fight (HIDDEN_TYPES) are not answered here: they are the rule set's
// gates, which the game opens or keeps shut on the glow itself.
import { HIDDEN_TYPES, PERCENT_TYPES } from "./proc-rules.interface";
import type { ProcCondition, ProcRuleSet } from "./proc-rows.interface";

/** A readable condition's answer: yes, no, or unknown (undefined). */
export type ConditionCheck = (this: void, condition: ProcCondition) => boolean | undefined;

/** Is it a condition the game decides in a fight (a buff's stacks, a health or mana percent)? */
export function isGameDecided(condition: ProcCondition): boolean {
    return HIDDEN_TYPES.includes(condition.type);
}

/** The answer of one readable condition, NOT applied: unknown stays unknown. */
export function evaluateCondition(condition: ProcCondition, check: ConditionCheck): boolean | undefined {
    const doesHold = check(condition);
    if (doesHold === undefined) return undefined;
    return condition.isNot === true ? !doesHold : doesHold;
}

/**
 * What the rule set's readable conditions say, AND'ed: all hold (true), one does not (false: a no wins over an unknown), or
 * none fails but one is unknown (undefined). Its gates are left to the game. No table made: this runs on every tick.
 */
export function readRuleSet(ruleSet: ProcRuleSet, check: ConditionCheck): boolean | undefined {
    let doesHold: boolean | undefined = true;
    for (const condition of ruleSet.conditions) {
        if (isGameDecided(condition)) continue;
        const doesEachHold = evaluateCondition(condition, check);
        if (doesEachHold === false) return false;
        if (doesEachHold === undefined) doesHold = undefined;
    }
    return doesHold;
}

/** Does the rule set light its row by itself: switched on, no gate, and all its conditions holding (none unknown)? */
export function isRuleSetLit(ruleSet: ProcRuleSet, check: ConditionCheck): boolean {
    if (ruleSet.isOff === true) return false;
    for (const condition of ruleSet.conditions) if (isGameDecided(condition)) return false;
    return readRuleSet(ruleSet, check) === true;
}

/** Has the rule set a condition only the game decides in a fight (its glow is the game's to show)? */
export function hasGates(ruleSet: ProcRuleSet): boolean {
    return ruleSet.conditions.some((condition) => isGameDecided(condition));
}

/**
 * Can the message of one of these rows stay away while its glow shows? A message fades by one hidden percent (health, mana);
 * by the stacks, energy or rage the game hides in a fight, or by two numbers, it cannot.
 */
export function canMissMessage(rows: { ruleSets: ProcRuleSet[] }[]): boolean {
    return rows.some((row) =>
        row.ruleSets.some((ruleSet) => {
            const gates = ruleSet.conditions.filter((condition) => isGameDecided(condition));
            return ruleSet.isOff !== true && (gates.length > 1 || gates.some((gate) => !PERCENT_TYPES.includes(gate.type)));
        }),
    );
}

/**
 * Do only the game's gates light these rows (every rule set switched on has a gate; a row with none on lights nothing)? Their
 * look then can't sound or time.
 */
export function isGameLitOnly(rows: { ruleSets: ProcRuleSet[] }[]): boolean {
    const onSets = rows.map((row) => row.ruleSets.filter((ruleSet) => ruleSet.isOff !== true)).filter((sets) => sets.length > 0);
    return onSets.length > 0 && onSets.every((sets) => sets.every((ruleSet) => hasGates(ruleSet)));
}

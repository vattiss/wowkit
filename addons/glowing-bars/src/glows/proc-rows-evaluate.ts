// What a rule set of a proc row says now (see proc-rows.interface.ts): plain logic, no game calls. A readable condition
// answers yes, no or unknown (the game hides it, and nothing else tells); NOT turns yes and no round and leaves unknown as
// it is. The conditions only the game may know in a fight (HIDDEN_TYPES) are not answered here: they are the rule set's
// gates, which the game opens or keeps shut on the glow itself.
import { HIDDEN_TYPES } from "./proc-rules.interface";
import type { ProcCondition, ProcRuleSet } from "./proc-rows.interface";

/** A readable condition's answer: yes, no, or unknown (undefined). */
export type ConditionCheck = (this: void, condition: ProcCondition) => boolean | undefined;

export interface RuleSetAnswer {
    /** All its readable conditions hold (true), one does not (false), or none fails but one is unknown (undefined). */
    doesHold: boolean | undefined;
    /** Its conditions the game decides in a fight: each a gate on the glow. */
    gates: ProcCondition[];
}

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

/** What the rule set says: AND over its readable conditions (a no wins over an unknown), and its gates. */
export function evaluateRuleSet(ruleSet: ProcRuleSet, check: ConditionCheck): RuleSetAnswer {
    const gates: ProcCondition[] = [];
    let doesHold: boolean | undefined = true;
    for (const condition of ruleSet.conditions) {
        if (isGameDecided(condition)) {
            gates.push(condition);
            continue;
        }
        const doesEachHold = evaluateCondition(condition, check);
        if (doesEachHold === false) return { doesHold: false, gates };
        if (doesEachHold === undefined) doesHold = undefined;
    }
    return { doesHold, gates };
}

/** Does the rule set light its row by itself: switched on, all its conditions readable, and all of them holding? */
export function isRuleSetLit(ruleSet: ProcRuleSet, check: ConditionCheck): boolean {
    if (ruleSet.isOff === true) return false;
    const { doesHold, gates } = evaluateRuleSet(ruleSet, check);
    return doesHold === true && gates.length === 0;
}

/** Has the rule set a condition only the game decides in a fight (its glow is the game's to show)? */
export function hasGates(ruleSet: ProcRuleSet): boolean {
    return ruleSet.conditions.some((condition) => isGameDecided(condition));
}

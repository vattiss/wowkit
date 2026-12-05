// The old proc rules (a spell, one condition, Glow or No glow, a priority, a group) as proc rows: plain logic, no game calls.
// A group becomes a row of that name (no group: the spell's row of no name), and each Glow rule a rule set of its own. Today
// the first number at which any rule holds decides, a Glow winning over a No glow of the same number; so a No glow rule
// becomes "AND not …" in the rule sets of the spell's Glow rules of a larger number, whichever row they are in. Where the
// old engine took an unknown No glow for "does not hold", NOT keeps it unknown and the rule set dark (on purpose).
import { HIDDEN_TYPES, type BuiltInProcRule, type ProcRule } from "./proc-rules.interface";
import type { ProcCondition, ProcRow, ProcRuleSet } from "./proc-rows.interface";

/** A condition as the engine asks it, with what the old rule knew of it beyond what is saved. */
export interface EngineCondition extends ProcCondition {
    /** A rule of the player's: its buff may be told by the addon's memory of it too. */
    isOwn?: boolean;
    /** Where the game hides the target's type, the spell's range check stands in (Exorcism). */
    isRangeFallback?: boolean;
}

export interface EngineRuleSet extends ProcRuleSet {
    conditions: EngineCondition[];
}

export interface EngineRow extends ProcRow {
    ruleSets: EngineRuleSet[];
}

/** How the conversion names a spell (every rank one, by its name) and tells a group's row switched off on the Procs tab. */
export interface ConvertContext {
    findSpellKey: (this: void, spellId: number) => string;
    isGroupOff: (this: void, spellId: number, group: string) => boolean;
}

function convertRule(rule: BuiltInProcRule, isNot = false): EngineCondition {
    return {
        type: rule.kind,
        value: rule.value,
        stacks: rule.kind === "buffStacks" ? rule.stacks : undefined,
        isNot: isNot ? true : undefined,
        isOwn: rule.isOwn === true ? true : undefined,
        isRangeFallback: rule.isRangeFallback === true ? true : undefined,
    };
}

/** The rules of each spell (by its key), in the order the spells came, each list sorted by priority (stable). */
function splitBySpell(rules: BuiltInProcRule[], context: ConvertContext): BuiltInProcRule[][] {
    const bySpell = new LuaMap<string, BuiltInProcRule[]>();
    const lists: BuiltInProcRule[][] = [];
    for (const rule of rules) {
        const key = context.findSpellKey(rule.spellId);
        let list = bySpell.get(key);
        if (list === undefined) {
            list = [];
            bySpell.set(key, list);
            lists.push(list);
        }
        list.push(rule);
    }
    for (const list of lists) {
        const order = new LuaMap<BuiltInProcRule, number>();
        list.forEach((rule, index) => order.set(rule, index));
        list.sort((a, b) => (a.priority !== b.priority ? a.priority - b.priority : order.get(a)! - order.get(b)!));
    }
    return lists;
}

/** One spell's rules as its rows: a row for each group, in the order the groups first come (the lowest number first). */
function convertSpell(rules: ProcRule[], context: ConvertContext, takeOwnIndex: () => number): EngineRow[] {
    // A No glow rule blocks while it is on, in a group switched on, and readable: one on a game-decided type never held
    const isBlocking = (rule: ProcRule) =>
        rule.result === "noGlow" &&
        rule.isOff !== true &&
        !HIDDEN_TYPES.includes(rule.kind) &&
        (rule.group === undefined || !context.isGroupOff(rule.spellId, rule.group));
    const blockers = rules.filter((rule) => isBlocking(rule));
    const rows: EngineRow[] = [];
    const byGroup = new LuaMap<string, EngineRow>();
    for (const rule of rules) {
        if (rule.result !== "glow") continue;
        const groupKey = rule.group ?? "";
        let row = byGroup.get(groupKey);
        if (row === undefined) {
            const isOwn = (rule as BuiltInProcRule).isOwn === true;
            const id = isOwn ? string.format("own.%d", takeOwnIndex()) : string.format("built-in.%d.%s", rule.spellId, groupKey);
            row = { id, spellId: rule.spellId, name: rule.group, ruleSets: [] };
            byGroup.set(groupKey, row);
            rows.push(row);
        }
        const conditions = [convertRule(rule)];
        for (const blocker of blockers) if (blocker.priority < rule.priority) conditions.push(convertRule(blocker, true));
        const ruleSet: EngineRuleSet = { conditions, isOff: rule.isOff === true ? true : undefined };
        row.ruleSets.push(ruleSet);
    }
    return rows;
}

/**
 * The old rules that count (the built-in ones not switched off, and the player's) as rows. A rule switched off becomes a
 * rule set switched off; a No glow rule of a group switched off blocks nothing, as before.
 */
export function convertOldRules(rules: BuiltInProcRule[], context: ConvertContext): EngineRow[] {
    let ownIndex = 0;
    const takeOwnIndex = () => ++ownIndex;
    const rows: EngineRow[] = [];
    for (const list of splitBySpell(rules, context)) rows.push(...convertSpell(list, context, takeOwnIndex));
    return rows;
}

// The proc rows the engine reads: the addon's built-in rows of the class as the player left them (a deleted one gone, a
// changed one with the player's rule sets), then the player's own. Plain logic, no game calls.
import { ITEM_CONDITION_TYPES } from "./proc-rules.interface";
import { RANGE_FALLBACK_SPELLS } from "./proc-rows.constants";
import type { ProcCondition, ProcRow, ProcRuleSet, SavedProcRows } from "./proc-rows.interface";

/** A condition as the engine asks it, with what it knows of the row beyond what is saved. */
export interface EngineCondition extends ProcCondition {
    /** In a row of the player's: its buff may be told by the addon's memory of it too. */
    isOwn?: boolean;
    /** Where the game hides the target's type, the spell's range check stands in (Exorcism). */
    isRangeFallback?: boolean;
}

export interface EngineRuleSet extends ProcRuleSet {
    conditions: EngineCondition[];
}

export interface EngineRow extends ProcRow {
    ruleSets: EngineRuleSet[];
    /** A built-in row whose rule sets the player changed. */
    isChanged?: boolean;
}

function markRuleSets(ruleSets: ProcRuleSet[], mark: (this: void, condition: ProcCondition) => EngineCondition): EngineRuleSet[] {
    return ruleSets.map((ruleSet) => ({ ...ruleSet, conditions: ruleSet.conditions.map((condition) => mark(condition)) }));
}

/** A row on an item: a rule set that asks anything of a spell lights nothing (the engine's copy is off; the saved one stays). */
function markItemRow(row: EngineRow): EngineRow {
    if (row.itemId === undefined) return row;
    const isForItem = (ruleSet: EngineRuleSet) => ruleSet.conditions.every((condition) => ITEM_CONDITION_TYPES.includes(condition.type));
    return { ...row, ruleSets: row.ruleSets.map((ruleSet) => (isForItem(ruleSet) ? ruleSet : { ...ruleSet, isOff: true })) };
}

/** The buffs a built-in row asks for as the addon made it: short procs, which the memory must not keep up. */
function listDefaultBuffs(row: ProcRow): number[] {
    const buffs: number[] = [];
    for (const ruleSet of row.ruleSets) {
        for (const condition of ruleSet.conditions)
            if (condition.type === "buff" && condition.value !== undefined) buffs.push(condition.value);
    }
    return buffs;
}

/**
 * The rows of the class in the engine's order: the built-in ones, then the player's. A buff the player asks for, in a row of
 * their own or added to a built-in one, may be told by the addon's memory of it too; a creature type asked by a spell of
 * RANGE_FALLBACK_SPELLS in a built-in row, by its range check.
 */
export function listEngineRows(builtInRows: ProcRow[], saved: SavedProcRows): EngineRow[] {
    const rows: EngineRow[] = [];
    for (const row of builtInRows) {
        if (saved.deleted[row.id] === true) continue;
        const isRangeFallback = RANGE_FALLBACK_SPELLS.includes(row.spellId);
        const defaultBuffs = listDefaultBuffs(row);
        const ruleSets = markRuleSets(saved.changed[row.id] ?? row.ruleSets, (condition) => {
            if (condition.type === "buff" && !defaultBuffs.includes(condition.value ?? 0)) return { ...condition, isOwn: true };
            return isRangeFallback && condition.type === "targetType" ? { ...condition, isRangeFallback: true } : condition;
        });
        rows.push(markItemRow({ ...row, ruleSets, isChanged: saved.changed[row.id] !== undefined ? true : undefined }));
    }
    for (const row of saved.own)
        rows.push(markItemRow({ ...row, ruleSets: markRuleSets(row.ruleSets, (condition) => ({ ...condition, isOwn: true })) }));
    return rows;
}

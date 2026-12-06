// The proc rows as the player keeps them are made once from the old rules (and made again only by Restore my old rules): the
// built-in rules of every class, as a profile may serve characters of several classes, those switched off as off, the
// player's own rules, and the procs added by their IDs. The old keys stay as they are, for older builds and for Restore.
import { BUILT_IN_PROC_RULES } from "./proc-rules.constants";
import { buildProcRuleKey, type BuiltInProcRule, type ProcRule } from "./proc-rules.interface";
import { convertOldSettings, type ConvertContext } from "./proc-rows-convert";
import { BUILT_IN_PROC_ROWS, EVERYONE_PROC_ROWS } from "./proc-rows.constants";
import type { ProcRow, SavedProcRows } from "./proc-rows.interface";

/** The old keys the rows are made from. */
export interface OldRuleSettings {
    procRules: ProcRule[];
    disabledProcRules: { [ruleKey: string]: boolean | undefined };
    /** The procs the player added by their IDs on the Procs tab. */
    addedProcs: number[];
}

/** The lists of every class, one after another in the order of the classes' tokens. */
function listEveryClass<T>(byClass: { [classToken: string]: T[] | undefined }): T[] {
    const all: T[] = [];
    for (const classToken of Object.keys(byClass).sort()) all.push(...(byClass[classToken] ?? []));
    return all;
}

/** The old rules as rows (see convertOldSettings). */
export function convertOldRules(old: OldRuleSettings, context: ConvertContext): SavedProcRows {
    const defaultRules = listEveryClass(BUILT_IN_PROC_RULES);
    const builtIn = defaultRules.map((rule) => (old.disabledProcRules[buildProcRuleKey(rule)] === true ? { ...rule, isOff: true } : rule));
    const own = old.procRules.map((rule): BuiltInProcRule => ({ ...rule, isOwn: true }));
    return convertOldSettings(
        { rules: [...builtIn, ...own], defaultRules, addedProcs: old.addedProcs },
        listEveryClass(BUILT_IN_PROC_ROWS),
        context,
    );
}

/** The built-in row of this ID, of whichever class (or of every class). */
export function findBuiltInRow(rowId: string): ProcRow | undefined {
    return [...listEveryClass(BUILT_IN_PROC_ROWS), ...EVERYONE_PROC_ROWS].find((row) => row.id === rowId);
}

/** Has the player old rules of their own to make the rows from again: a rule, or a built-in one switched off? */
export function hasOldRules(old: OldRuleSettings): boolean {
    if (old.procRules.length > 0) return true;
    for (const [, isOff] of pairs(old.disabledProcRules)) if (isOff === true) return true;
    return false;
}

// The old proc rules (a spell, one condition, Glow or No glow, a priority, a group) as proc rows: plain logic, no game calls.
// A group becomes a row of that name (no group: the spell's row of no name), and each Glow rule a rule set of its own. Today
// the first number at which any rule holds decides, a Glow winning over a No glow of the same number; so a No glow rule
// becomes "AND not …" in the rule sets of the spell's Glow rules of a larger number, whichever row they are in. Where the
// old engine took an unknown No glow for "does not hold", NOT keeps it unknown and the rule set dark (on purpose).
import { HIDDEN_TYPES, type BuiltInProcRule, type ProcRule } from "./proc-rules.interface";
import {
    buildOwnRowId,
    createProcRows,
    type ProcCondition,
    type ProcRow,
    type ProcRuleSet,
    type SavedProcRows,
} from "./proc-rows.interface";

/** How the conversion names a spell (every rank one, by its name) and tells a group's row switched off on the Procs tab. */
export interface ConvertContext {
    findSpellKey: (this: void, spellId: number) => string;
    isGroupOff: (this: void, spellId: number, group: string) => boolean;
}

function convertRule(rule: ProcRule, isNot = false): ProcCondition {
    return {
        type: rule.kind,
        value: rule.value,
        stacks: rule.kind === "buffStacks" ? rule.stacks : undefined,
        isNot: isNot ? true : undefined,
    };
}

/** The rules of each spell (by its key), in the order the spells came, each list sorted by priority (stable). */
function splitBySpell(rules: ProcRule[], context: ConvertContext): ProcRule[][] {
    const bySpell = new LuaMap<string, ProcRule[]>();
    const lists: ProcRule[][] = [];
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
        const order = new LuaMap<ProcRule, number>();
        list.forEach((rule, index) => order.set(rule, index));
        list.sort((a, b) => (a.priority !== b.priority ? a.priority - b.priority : order.get(a)! - order.get(b)!));
    }
    return lists;
}

/**
 * One spell's rules as its rows: a row for each group, in the order the groups first come (the lowest number first). A rule
 * switched off becomes a rule set switched off.
 */
function convertSpell(rules: ProcRule[], context: ConvertContext): ProcRow[] {
    // A No glow rule blocks while it is on, in a group switched on, and readable: one on a game-decided type never held
    const isBlocking = (rule: ProcRule) =>
        rule.result === "noGlow" &&
        rule.isOff !== true &&
        !HIDDEN_TYPES.includes(rule.kind) &&
        (rule.group === undefined || !context.isGroupOff(rule.spellId, rule.group));
    const blockers = rules.filter((rule) => isBlocking(rule));
    const rows: ProcRow[] = [];
    const byGroup = new LuaMap<string, ProcRow>();
    for (const rule of rules) {
        if (rule.result !== "glow") continue;
        const groupKey = rule.group ?? "";
        let row = byGroup.get(groupKey);
        if (row === undefined) {
            // The ID is the saved row's to give (see convertOldSettings)
            row = { id: groupKey, spellId: rule.spellId, name: rule.group, ruleSets: [] };
            byGroup.set(groupKey, row);
            rows.push(row);
        }
        const conditions = [convertRule(rule)];
        for (const blocker of blockers) if (blocker.priority < rule.priority) conditions.push(convertRule(blocker, true));
        row.ruleSets.push({ conditions, isOff: rule.isOff === true ? true : undefined });
    }
    return rows;
}

function isSameCondition(a: ProcCondition, b: ProcCondition): boolean {
    return a.type === b.type && a.value === b.value && a.stacks === b.stacks && (a.isNot === true) === (b.isNot === true);
}

function isSameRuleSets(a: ProcRuleSet[], b: ProcRuleSet[]): boolean {
    if (a.length !== b.length) return false;
    return a.every((setA, index) => {
        const setB = b[index]!;
        if ((setA.isOff === true) !== (setB.isOff === true) || setA.conditions.length !== setB.conditions.length) return false;
        return setA.conditions.every((condition, at) => isSameCondition(condition, setB.conditions[at]!));
    });
}

/**
 * The old rules (the built-in ones, those switched off with isOff, and the player's) as the proc rows are saved. A row of a
 * built-in rule's group (or of no group) of a spell is that built-in row: kept by its ID where it differs from the addon's,
 * the player's rules of the same group in it. Every other row is the player's own. A No glow rule of a group switched off
 * on the Procs tab blocks nothing, as before.
 */
export function convertOldSettings(rules: BuiltInProcRule[], builtInRows: ProcRow[], context: ConvertContext): SavedProcRows {
    const saved = createProcRows();
    for (const list of splitBySpell(rules, context)) {
        for (const row of convertSpell(list, context)) {
            const spellKey = context.findSpellKey(row.spellId);
            const builtIn = builtInRows.find((each) => each.name === row.name && context.findSpellKey(each.spellId) === spellKey);
            if (builtIn === undefined) saved.own.push({ ...row, id: buildOwnRowId(saved.own.length + 1) });
            else if (!isSameRuleSets(row.ruleSets, builtIn.ruleSets)) saved.changed[builtIn.id] = row.ruleSets;
        }
    }
    saved.isConverted = true;
    return saved;
}

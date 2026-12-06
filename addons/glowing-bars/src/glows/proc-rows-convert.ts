// The old proc rules (a spell, one condition, Glow or No glow, a priority, a group) as proc rows: plain logic, no game calls.
// A group becomes a row of that name (no group: the spell's row of no name), and each Glow rule a rule set of its own. Today
// the first number at which any rule holds decides, a Glow winning over a No glow of the same number; so a No glow rule
// becomes "AND not …" in the rule sets of the spell's Glow rules of a larger number, whichever row they are in. Where the
// old engine took an unknown No glow for "does not hold", NOT keeps it unknown and the rule set dark (on purpose).
import { findGlowOnlyGroup, HIDDEN_TYPES, type BuiltInProcRule, type ProcRule } from "./proc-rules.interface";
import { hasGates } from "./proc-rows-evaluate";
import {
    buildOwnRowId,
    createProcRows,
    isSameConditions,
    isSameRuleSets,
    type ProcCondition,
    type ProcRow,
    type ProcRuleSet,
    type SavedProcRows,
} from "./proc-rows.interface";

/**
 * How the conversion names a spell (every rank one, by its name) and tells a group's row, or the spell's own, switched off on
 * the Procs tab.
 */
export interface ConvertContext {
    findSpellKey: (this: void, spellId: number) => string;
    isGroupOff: (this: void, spellId: number, group: string) => boolean;
    isSpellOff: (this: void, spellId: number) => boolean;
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
function splitBySpell<T extends ProcRule>(rules: T[], context: ConvertContext): T[][] {
    const bySpell = new LuaMap<string, T[]>();
    const lists: T[][] = [];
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
        const order = new LuaMap<T, number>();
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
        // A rule only the game decides in a fight had a row of its own, named by its condition where it had no group
        const group = HIDDEN_TYPES.includes(rule.kind) ? findGlowOnlyGroup(rule) : rule.group;
        const groupKey = group ?? "";
        let row = byGroup.get(groupKey);
        if (row === undefined) {
            // The ID is the saved row's to give (see convertOldSettings)
            row = { id: groupKey, spellId: rule.spellId, name: group, ruleSets: [] };
            byGroup.set(groupKey, row);
            rows.push(row);
        }
        const conditions = [convertRule(rule)];
        for (const blocker of blockers) if (blocker.priority < rule.priority) conditions.push(convertRule(blocker, true));
        row.ruleSets.push({ conditions, isOff: rule.isOff === true ? true : undefined });
    }
    if (rules.length > 0 && context.isSpellOff(rules[0]!.spellId)) setOffBySpellSwitch(rows);
    return rows;
}

/**
 * The spell's own switch, off, darkened all its rows while none was of no name or read out of a fight. No longer theirs (see
 * hasOnlyGroupRows), they come in off then.
 */
function setOffBySpellSwitch(rows: ProcRow[]): void {
    const isReadOrPlain = (row: ProcRow) => row.name === undefined || row.ruleSets.some((each) => each.isOff !== true && !hasGates(each));
    if (rows.some((row) => isReadOrPlain(row))) return;
    for (const row of rows) for (const ruleSet of row.ruleSets) ruleSet.isOff = true;
}

/** The types of a No glow rule whose answer the game can hide: unknown, it now keeps the spell dark. */
const HIDDEN_NO_GLOW_TYPES = ["buff", "targetType", ...HIDDEN_TYPES];

/**
 * The spells with rules of the player's whose rows may glow otherwise than the old rules did ("Check this spell"): a No glow
 * rule the game can hide the answer of (a buff, a creature type), or on what it decides in a fight (converted as off); the
 * player's rules in more than one group (they all glow now); a rule on the talent tree (the Talent column does it now).
 */
function listCheckSpells(rules: BuiltInProcRule[], context: ConvertContext): number[] {
    const marked: number[] = [];
    for (const list of splitBySpell(rules, context)) {
        const own = list.filter((rule) => rule.isOwn === true);
        if (own.length === 0) continue;
        const groups: string[] = [];
        for (const rule of own) if (rule.result === "glow" && !groups.includes(rule.group ?? "")) groups.push(rule.group ?? "");
        const isHiddenNoGlow = list.some((rule) => rule.result === "noGlow" && HIDDEN_NO_GLOW_TYPES.includes(rule.kind));
        if (isHiddenNoGlow || groups.length > 1 || own.some((rule) => rule.kind === "myTree")) marked.push(list[0]!.spellId);
    }
    return marked;
}

/** What the old proc rules of a class were: the player's settings, and the addon's built-in rules they started from. */
export interface OldProcSettings {
    /** Every old rule: the class's built-in ones (those the player switched off, isOff) and the player's. */
    rules: BuiltInProcRule[];
    /** The class's built-in rules as the addon made them. */
    defaultRules: BuiltInProcRule[];
    /** The procs the player added by their IDs on the Procs tab. */
    addedProcs: number[];
}

/** The rows of the old rules, by their spell's key and name. */
function mapRows(rules: ProcRule[], context: ConvertContext): LuaMap<string, ProcRow> {
    const rows = new LuaMap<string, ProcRow>();
    for (const list of splitBySpell(rules, context)) {
        for (const row of convertSpell(list, context)) rows.set(`${context.findSpellKey(row.spellId)}|${row.name ?? ""}`, row);
    }
    return rows;
}

/**
 * A built-in row's rule sets as the player had them: one made of an old built-in rule (switched off, perhaps) takes the
 * conditions the built-in row has at its place, which may ask more than the old rule did (Execute's Defensive Stance).
 */
function takeBuiltInConditions(ruleSets: ProcRuleSet[], unchanged: ProcRow | undefined, builtIn: ProcRow): ProcRuleSet[] {
    if (unchanged === undefined || unchanged.ruleSets.length !== builtIn.ruleSets.length) return ruleSets;
    return ruleSets.map((ruleSet) => {
        const index = unchanged.ruleSets.findIndex((each) => isSameConditions(each.conditions, ruleSet.conditions));
        const conditions = builtIn.ruleSets[index]?.conditions;
        return conditions !== undefined ? { ...ruleSet, conditions: conditions.map((condition) => ({ ...condition })) } : ruleSet;
    });
}

/**
 * The old rules as the proc rows are saved. A row of a built-in rule's group (or of no group) of a spell is that built-in
 * row, kept by its ID only where the player changed it (it differs from the row of the addon's old rules): the player's
 * rules of the same group join it. Every other row is the player's own. A No glow rule of a group switched off on the Procs
 * tab blocks nothing, as before. A proc the player added by its ID, with no row from the rules, becomes a row of theirs lit
 * while the game calls it usable, as it glowed.
 */
export function convertOldSettings(old: OldProcSettings, builtInRows: ProcRow[], context: ConvertContext): SavedProcRows {
    const saved = createProcRows();
    // The addon's rules as it made them: nothing switched off on the Procs tab, so the player's switches count as a change
    const defaults = mapRows(old.defaultRules, { ...context, isGroupOff: () => false, isSpellOff: () => false });
    for (const [key, row] of mapRows(old.rules, context)) {
        const spellKey = context.findSpellKey(row.spellId);
        const builtIn = builtInRows.find((each) => each.name === row.name && context.findSpellKey(each.spellId) === spellKey);
        if (builtIn === undefined) {
            saved.own.push({ ...row, id: buildOwnRowId(saved.own.length + 1) });
            continue;
        }
        const unchanged = defaults.get(key);
        if (unchanged !== undefined && isSameRuleSets(row.ruleSets, unchanged.ruleSets)) continue;
        const ruleSets = takeBuiltInConditions(row.ruleSets, unchanged, builtIn);
        if (!isSameRuleSets(ruleSets, builtIn.ruleSets)) saved.changed[builtIn.id] = ruleSets;
    }
    const hasRow = (spellKey: string) => [...builtInRows, ...saved.own].some((row) => context.findSpellKey(row.spellId) === spellKey);
    for (const spellId of old.addedProcs) {
        if (hasRow(context.findSpellKey(spellId))) continue;
        saved.own.push({ id: buildOwnRowId(saved.own.length + 1), spellId, ruleSets: [{ conditions: [{ type: "usable" }] }] });
    }
    const checkSpells = listCheckSpells(old.rules, context);
    if (checkSpells.length > 0) saved.checkSpells = checkSpells;
    saved.isConverted = true;
    return saved;
}

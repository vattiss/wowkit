// The proc rows (the reworked proc rules, behind the beta switch): a row is a spell and an optional name on the Procs tab,
// lit by its rule sets. The row glows while any of its rule sets holds (OR); a rule set holds while all of its conditions
// do (AND); any condition may be negated (NOT). Rows stand alone: no order and no logic between them. A row may light an
// item instead of a spell (a mana gem): its spellId is then the item's button key, its glows and looks go as a spell's.
import { getItemButtonKey } from "@wowkit/wow";
import { PROC_CONDITION_TYPES, type ProcConditionType } from "./proc-rules.interface";

/** One condition of a rule set: what it asks (its type, the old rules' kinds), and whether its answer is turned round. */
export interface ProcCondition {
    type: ProcConditionType;
    /** The buff's spell ID, the creature type's ID, the percent, the role or the tree, for the types that take one. */
    value?: number;
    /** The stacks a buffStacks condition's buff needs, at least. */
    stacks?: number;
    /** NOT: it holds where the condition does not. */
    isNot?: boolean;
}

/** The conditions that must all hold for the row to glow by this rule set. */
export interface ProcRuleSet {
    conditions: ProcCondition[];
    /** Switched off by the player (its Enabled in the rules window). */
    isOff?: boolean;
    /** It writes to the chat what the game hid in a fight (its Log). */
    isLogged?: boolean;
}

/** A row of the Procs tab: a spell, a name of the player's (shown in brackets after the spell's), and its rule sets. */
export interface ProcRow {
    /** Stable: "WARLOCK.shadowBolt" for a built-in row, "own.3" for one of the player's. */
    id: string;
    /** The spell; for a row on an item, the item's button key (see getItemButtonKey). */
    spellId: number;
    /** A row on an item: the item. */
    itemId?: number;
    name?: string;
    ruleSets: ProcRuleSet[];
}

/** What the player keeps of the rows: their own, and what they changed of the addon's. */
export interface SavedProcRows {
    /** The player's own rows. */
    own: ProcRow[];
    /** The rule sets of the built-in rows the player changed, by the row's ID; Defaults drops the entry. */
    changed: { [rowId: string]: ProcRuleSet[] | undefined };
    /** The built-in rows the player deleted, by the row's ID. */
    deleted: { [rowId: string]: true | undefined };
    /** The rows were made from the old rules once: they are not made again, whatever the old keys say. */
    isConverted: boolean;
    /**
     * The built-in rows new since the player's config was made (NEW_ROW_IDS), by ID: offered (switched off, on the Suggested
     * card) or done with (taken, dismissed, or on from the start for a new player). None: not looked at yet.
     */
    newRows?: { [rowId: string]: NewRowState | undefined };
    /** The spells (by their IDs) whose converted rules may glow otherwise than the old ones did: "Check this spell". */
    checkSpells?: number[];
    /** The one-time note on the converted rules was read. */
    isNoteDone?: boolean;
}

/** Where a new built-in row stands with the player: on the Suggested card, or done with. */
export type NewRowState = "offered" | "done";

/** The start of the ID of a row of the player's. */
export const OWN_ROW_PREFIX = "own.";

/** Is it the ID of a row of the player's (not one of the addon's)? */
export function isOwnRowId(rowId: string): boolean {
    return string.sub(rowId, 1, OWN_ROW_PREFIX.length) === OWN_ROW_PREFIX;
}

/** No rows of the player's, nothing of the addon's changed, not converted yet (a new table each time). */
export function createProcRows(): SavedProcRows {
    return { own: [], changed: {}, deleted: {}, isConverted: false };
}

/** The ID of the player's row of this number ("own.3"). */
export function buildOwnRowId(index: number): string {
    return string.format("%s%d", OWN_ROW_PREFIX, index);
}

function isSameCondition(a: ProcCondition, b: ProcCondition): boolean {
    return a.type === b.type && a.value === b.value && a.stacks === b.stacks && (a.isNot === true) === (b.isNot === true);
}

/** Are the conditions the same, in order? */
export function isSameConditions(a: ProcCondition[], b: ProcCondition[]): boolean {
    return a.length === b.length && a.every((condition, at) => isSameCondition(condition, b[at]!));
}

/** Are the lists the same: each rule set's conditions in order, its switch and its Log? */
export function isSameRuleSets(a: ProcRuleSet[], b: ProcRuleSet[]): boolean {
    if (a.length !== b.length) return false;
    return a.every((setA, index) => {
        const setB = b[index]!;
        if ((setA.isOff === true) !== (setB.isOff === true) || (setA.isLogged === true) !== (setB.isLogged === true)) return false;
        return isSameConditions(setA.conditions, setB.conditions);
    });
}

/** A copy of the rule sets, each condition its own table. */
export function copyRuleSets(ruleSets: ProcRuleSet[]): ProcRuleSet[] {
    return ruleSets.map((ruleSet) => ({ ...ruleSet, conditions: ruleSet.conditions.map((condition) => ({ ...condition })) }));
}

function repairCondition(condition: unknown): ProcCondition | undefined {
    if (type(condition) !== "table") return undefined;
    const { type: conditionType, value, stacks, isNot } = condition as ProcCondition;
    if (!PROC_CONDITION_TYPES.includes(conditionType)) return undefined;
    return {
        type: conditionType,
        value: tonumber(value),
        stacks: conditionType === "buffStacks" ? tonumber(stacks) : undefined,
        isNot: isNot === true ? true : undefined,
    };
}

/** The rule sets kept: each with its known conditions; one left with none is dropped (it would hold for nothing). */
export function repairRuleSets(ruleSets: unknown): ProcRuleSet[] {
    if (type(ruleSets) !== "table") return [];
    const repaired: ProcRuleSet[] = [];
    for (const ruleSet of ruleSets as ProcRuleSet[]) {
        if (type(ruleSet) !== "table" || type(ruleSet.conditions) !== "table") continue;
        const conditions: ProcCondition[] = [];
        for (const condition of ruleSet.conditions) {
            const kept = repairCondition(condition);
            if (kept !== undefined) conditions.push(kept);
        }
        if (conditions.length === 0) continue;
        repaired.push({
            conditions,
            isOff: ruleSet.isOff === true ? true : undefined,
            isLogged: ruleSet.isLogged === true ? true : undefined,
        });
    }
    return repaired;
}

/** What a saved row lights: its spell, or its item (the key made from it); undefined for neither. */
function readRowSpell(row: ProcRow): { spellId: number; itemId?: number } | undefined {
    const itemId = tonumber(row.itemId);
    if (itemId !== undefined) return { spellId: getItemButtonKey(itemId), itemId };
    const spellId = tonumber(row.spellId);
    return spellId !== undefined ? { spellId } : undefined;
}

/** The player's rows kept: each with a spell or an item and a stable ID of its own (a missing or repeated one gets the next free). */
function repairOwnRows(rows: unknown): ProcRow[] {
    if (type(rows) !== "table") return [];
    const kept: ProcRow[] = [];
    const ids = new LuaSet<string>();
    let next = 1;
    for (const row of rows as ProcRow[]) {
        const lit = type(row) === "table" ? readRowSpell(row) : undefined;
        if (lit === undefined) continue;
        let id = type(row.id) === "string" && string.sub(row.id, 1, OWN_ROW_PREFIX.length) === OWN_ROW_PREFIX ? row.id : undefined;
        if (id === undefined || ids.has(id)) {
            while (ids.has(buildOwnRowId(next))) next++;
            id = buildOwnRowId(next);
        }
        ids.add(id);
        const name = type(row.name) === "string" ? string.match(row.name as string, "^%s*(.-)%s*$")[0] : undefined;
        kept.push({ id, ...lit, name: name !== "" ? name : undefined, ruleSets: repairRuleSets(row.ruleSets) });
    }
    return kept;
}

/** The rows as saved, kept only as far as they make sense. */
export function repairProcRows(saved: unknown): SavedProcRows {
    if (type(saved) !== "table") return createProcRows();
    const { own, changed, deleted, isConverted, newRows, checkSpells, isNoteDone } = saved as SavedProcRows;
    const keptChanged: SavedProcRows["changed"] = {};
    if (type(changed) === "table") {
        for (const [id, ruleSets] of pairs(changed)) if (type(id) === "string") keptChanged[id] = repairRuleSets(ruleSets);
    }
    const keptDeleted: SavedProcRows["deleted"] = {};
    if (type(deleted) === "table")
        for (const [id, isDeleted] of pairs(deleted)) if (type(id) === "string" && isDeleted === true) keptDeleted[id] = true;
    const repaired: SavedProcRows = {
        own: repairOwnRows(own),
        changed: keptChanged,
        deleted: keptDeleted,
        isConverted: isConverted === true,
    };
    repairExtras({ newRows, checkSpells, isNoteDone }, repaired);
    return repaired;
}

/** What came with the rows later (the new rows offered, the spells to check, the note read), kept as far as it makes sense. */
function repairExtras(extras: Pick<SavedProcRows, "newRows" | "checkSpells" | "isNoteDone">, repaired: SavedProcRows): void {
    const { newRows, checkSpells, isNoteDone } = extras;
    if (type(newRows) === "table") {
        repaired.newRows = {};
        for (const [id, state] of pairs(newRows!)) if (state === "offered" || state === "done") repaired.newRows[id as string] = state;
    }
    if (type(checkSpells) === "table")
        repaired.checkSpells = (checkSpells as unknown[]).filter((id) => tonumber(id) !== undefined) as number[];
    if (isNoteDone === true) repaired.isNoteDone = true;
}

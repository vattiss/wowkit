// What the rule set editor offers: the types of a condition in the order of its list, the starting points of a new rule set,
// how a condition of a type starts, and the buffs to pick from (those the class's and the player's rows ask for, and the ones
// the Cooldown Manager lists for the spells the player knows).
import type { CooldownsService, CooldownViewerService, SpellsService } from "@wowkit/wow";
import type { TextKey } from "../locale/texts.constants";
import { HIDDEN_TYPES, ITEM_CONDITION_TYPES, PERCENT_TYPES, type ProcConditionType } from "../glows/proc-rules.interface";
import { listClassRows } from "../glows/proc-rows.constants";
import type { ProcCondition, ProcRow } from "../glows/proc-rows.interface";

/** The types the type box lists, in its order (a talent tree not: the row's Talent column does it). */
export const OFFERED_TYPES: ProcConditionType[] = [
    "usable",
    "spellReady",
    "buff",
    "buffStacks",
    "myHealth",
    "myMana",
    "targetHealth",
    "inRange",
    "instant",
    "free",
    "targetType",
    "afterBlock",
    "afterDodge",
    "afterParry",
    "targetDodged",
    "comboPoints",
    "myRole",
    "myStance",
];

/** A starting point of a new rule set: its words in the list, and the conditions the editor starts with. */
export interface StartingPoint {
    text: TextKey;
    conditions: ProcCondition[];
}

/** Can a row on an item start from it: does it ask only what an item may (see ITEM_CONDITION_TYPES)? */
export function isForItems(conditions: ProcCondition[]): boolean {
    return conditions.every((condition) => ITEM_CONDITION_TYPES.includes(condition.type));
}

export const STARTING_POINTS: StartingPoint[] = [
    { text: "START_BUFF", conditions: [{ type: "buff" }] },
    { text: "START_STACKS", conditions: [{ type: "buffStacks", stacks: 2 }] },
    { text: "START_LOW_HEALTH", conditions: [{ type: "myHealth", value: 35 }] },
    { text: "START_TARGET_HEALTH", conditions: [{ type: "targetHealth", value: 20 }] },
    { text: "START_USABLE", conditions: [{ type: "usable" }] },
    { text: "START_CUSTOM", conditions: [] },
];

/** The first numbers of the types that take one: a percent, combo points (a finisher's 5). */
const FIRST_NUMBERS: { [conditionType in ProcConditionType]?: number } = { myHealth: 35, myMana: 35, targetHealth: 20, comboPoints: 5 };
const FIRST_STACKS = 2;
/** The Cooldown Manager's groups of buffs (Enum.CooldownViewerCategory: TrackedBuff, TrackedBar). */
const CDM_BUFF_CATEGORIES = [2, 3];
/** The types whose value is a choice of the editor's (a buff, a creature type, a role, a stance, a tree, a spell's cooldown). */
export const CHOSEN_TYPES: ProcConditionType[] = ["buff", "buffStacks", "targetType", "myRole", "myStance", "myTree", "spellReady"];

/** Does the game decide it in a fight (one of the 3 a glow may have)? */
export function isGated(conditionType: ProcConditionType): boolean {
    return HIDDEN_TYPES.includes(conditionType);
}

/** Does it take a compare and a number instead of NOT: one the game decides in a fight, and combo points? */
export function isCompared(conditionType: ProcConditionType): boolean {
    return isGated(conditionType) || conditionType === "comboPoints";
}

/** A condition of the type as the editor starts it: its usual number, no choice yet; NOT kept where the type takes it. */
export function createCondition(conditionType: ProcConditionType, old: ProcCondition | undefined): ProcCondition {
    const isNotKept = old !== undefined && !isCompared(conditionType) && !isCompared(old.type);
    // A buff's stacks keep the buff it asked for, and the other way round
    const isBuffKept = old !== undefined && isBuffType(conditionType) && isBuffType(old.type);
    return {
        type: conditionType,
        value: FIRST_NUMBERS[conditionType] ?? (isBuffKept ? old.value : undefined),
        stacks: conditionType === "buffStacks" ? FIRST_STACKS : undefined,
        isNot: isNotKept ? old.isNot : undefined,
    };
}

/** Does the type ask for a buff (up, or its stacks)? */
export function isBuffType(conditionType: ProcConditionType): boolean {
    return conditionType === "buff" || conditionType === "buffStacks";
}

/** Is its value a spell picked from a list or typed by its ID (a buff, a spell's cooldown)? */
export function isSpellPicked(conditionType: ProcConditionType): boolean {
    return isBuffType(conditionType) || conditionType === "spellReady";
}

/** Has the condition what its type needs: its choice, its number? */
export function isComplete(condition: ProcCondition): boolean {
    if (CHOSEN_TYPES.includes(condition.type) && condition.value === undefined) return false;
    if (PERCENT_TYPES.includes(condition.type) || condition.type === "comboPoints")
        return condition.value !== undefined && condition.value > 0;
    return condition.type !== "buffStacks" || (condition.stacks ?? 0) >= 1;
}

/** The buffs to pick from, one a name, by name. */
export function listBuffIds(
    classToken: string | undefined,
    ownRows: ProcRow[],
    viewer: CooldownViewerService,
    spells: SpellsService,
): number[] {
    const ids = listAskedBuffs([...listClassRows(classToken), ...ownRows]);
    for (const entry of viewer.listCatalog())
        if (CDM_BUFF_CATEGORIES.includes(entry.category) && entry.isKnown && entry.spellId !== undefined) ids.push(entry.spellId);
    return sortByName(ids, spells);
}

/** The spells of the spellbook with a cooldown of their own, to pick for Spell off cooldown: one a name, by name. */
export function listCooldownIds(spells: SpellsService, cooldowns: CooldownsService): number[] {
    return sortByName(
        spells.listSpellBookIds().filter((spellId) => cooldowns.getBaseCooldown(spellId) > 0),
        spells,
    );
}

/** The buffs the rows' conditions ask for. */
function listAskedBuffs(rows: ProcRow[]): number[] {
    const ids: number[] = [];
    for (const row of rows)
        for (const ruleSet of row.ruleSets)
            for (const { type: asked, value } of ruleSet.conditions) if (isBuffType(asked) && value !== undefined) ids.push(value);
    return ids;
}

/** The spells by name, one a name (the first ID of it kept), none of no name. */
function sortByName(ids: number[], spells: SpellsService): number[] {
    const names = new LuaSet<string>();
    const kept: { id: number; name: string }[] = [];
    for (const id of ids) {
        const name = spells.getSpellName(id);
        if (name === undefined || names.has(name)) continue;
        names.add(name);
        kept.push({ id, name });
    }
    kept.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    return kept.map((buff) => buff.id);
}

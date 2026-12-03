// The names of the class's talent trees, as the client gives them, in the player's language. Forever keeps the three classic
// trees side by side in one tree of the trait system; its groups name them, in the order the game's talent window shows
// their headers from left to right (as the trees' points are counted, by thirds of that width).
// A talent's rank: the rank of the tree's talent whose entry names a spell of that talent's name.
import { attempt } from "./protected-call.utils";
import { getReadable, isReadable } from "./secret-value.utils";

/** The name of the talent tree at this place (1 to 3: a paladin's Holy, Protection, Retribution); undefined when the client gives none. */
export function readTalentTreeName(tree: number): string | undefined {
    const configId = attempt(() => C_ClassTalents.GetActiveConfigID());
    const treeId = configId !== undefined ? attempt(() => C_Traits.GetConfigInfo(configId)?.treeIDs[0]) : undefined;
    if (treeId === undefined) return undefined;
    const name = attempt(() => C_Traits.GetGroupDisplayInfoByTreeID(treeId)?.[tree - 1]?.displayName);
    return isReadable(name) && type(name) === "string" && name !== "" ? (name as string) : undefined;
}

/** The spell a talent's entry teaches or names, as the client gives it. */
function findEntrySpell(configId: number, entryId: number): number | undefined {
    const definitionId = attempt(() => C_Traits.GetEntryInfo(configId, entryId)?.definitionID);
    const spellId = definitionId !== undefined ? attempt(() => C_Traits.GetDefinitionInfo(definitionId)?.spellID) : undefined;
    return isReadable(spellId) && type(spellId) === "number" ? spellId : undefined;
}

/** The rank of the talent at this node, if its entry names a spell of this name; undefined for another talent. */
function findNodeRank(configId: number, nodeId: number, name: string): number | undefined {
    const node = attempt(() => C_Traits.GetNodeInfo(configId, nodeId));
    const entryId = node?.activeEntry?.entryID ?? node?.entryIDs[0];
    const talentSpell = entryId !== undefined ? findEntrySpell(configId, entryId) : undefined;
    if (talentSpell === undefined || readSpellName(talentSpell) !== name) return undefined;
    return tonumber(getReadable(node!.currentRank)) ?? 0;
}

/**
 * The rank the player has of the talent of this spell (any of its ranks' IDs: the talent is found by its name, in the
 * client's own language); 0 when it has none, or the client does not say.
 */
export function readTalentRank(spellId: number): number {
    const name = readSpellName(spellId);
    const configId = attempt(() => C_ClassTalents.GetActiveConfigID());
    const treeId = configId !== undefined ? attempt(() => C_Traits.GetConfigInfo(configId)?.treeIDs[0]) : undefined;
    if (name === undefined || configId === undefined || treeId === undefined) return 0;
    for (const nodeId of attempt(() => C_Traits.GetTreeNodes(treeId)) ?? []) {
        const rank = findNodeRank(configId, nodeId, name);
        if (rank !== undefined) return rank;
    }
    return 0;
}

/** A spell's name in the client's language; undefined when the client gives none. */
function readSpellName(spellId: number): string | undefined {
    const name = attempt(() => C_Spell.GetSpellInfo(spellId)?.name);
    return isReadable(name) && type(name) === "string" && name !== "" ? (name as string) : undefined;
}

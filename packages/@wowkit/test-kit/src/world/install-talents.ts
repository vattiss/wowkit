// The talents: Forever keeps the three classic trees side by side in one tree of the trait system. The fake game has one
// talent in each third of it, with the points the test spent in that tree; then a talent for each the test names by its
// spell (with no place in the tree, so it counts in none), whose entry names that spell.
import type { ClientState } from "./client-state";
import { defineNamespace } from "./define";

const CONFIG_ID = 1;
const TREE_ID = 1;
/** A talent of each tree, where it sits across the tree (the real one runs from about 1000 to 11000). */
const TALENT_POSITIONS = [1000, 5000, 9000];

export function installTalents(state: ClientState): void {
    defineNamespace<typeof C_ClassTalents>("C_ClassTalents", {
        GetActiveConfigID: () => CONFIG_ID,
    });
    /** The talent named by its spell at this node; undefined for one of the three trees' own. */
    const findNamed = (nodeId: number) => state.talents?.[nodeId - TALENT_POSITIONS.length - 1];
    defineNamespace<typeof C_Traits>("C_Traits", {
        GetConfigInfo: () => ({ ID: CONFIG_ID, treeIDs: [TREE_ID] }) as TraitConfigInfo,
        GetTreeNodes: () => [1, 2, 3, ...(state.talents ?? []).map((_talent, index) => TALENT_POSITIONS.length + index + 1)],
        // The groups that name the three trees, left to right; none when the test names none
        GetGroupDisplayInfoByTreeID: () =>
            (state.talentTreeNames ?? []).map(
                (displayName, index) =>
                    ({
                        groupID: index + 1,
                        treeID: TREE_ID,
                        skillLineID: 0,
                        orderIndex: index,
                        displayName,
                        icon: 0,
                    }) as TraitGroupDisplayInfo,
            ),
        GetNodeInfo: (_configId, nodeId) => {
            const named = findNamed(nodeId);
            if (named !== undefined) return { ID: nodeId, currentRank: named.rank, entryIDs: [nodeId] } as unknown as TraitNodeInfo;
            const rank = state.talentPoints[nodeId - 1] ?? 0;
            return { ID: nodeId, posX: TALENT_POSITIONS[nodeId - 1]!, currentRank: rank, entryIDs: [] as number[] } as TraitNodeInfo;
        },
        // An entry and its definition share the node's ID
        GetEntryInfo: (_configId, entryId) => ({ definitionID: entryId }) as TraitEntryInfo,
        GetDefinitionInfo: (definitionId) => ({ spellID: findNamed(definitionId)?.spellId }) as TraitDefinitionInfo,
    });
}

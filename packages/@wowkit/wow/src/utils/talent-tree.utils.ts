// The names of the class's talent trees, as the client gives them, in the player's language. Forever keeps the three classic
// trees side by side in one tree of the trait system; its groups name them, in the order the game's talent window shows
// their headers from left to right (as the trees' points are counted, by thirds of that width).
import { attempt } from "./protected-call.utils";
import { isReadable } from "./secret-value.utils";

/** The name of the talent tree at this place (1 to 3: a paladin's Holy, Protection, Retribution); undefined when the client gives none. */
export function readTalentTreeName(tree: number): string | undefined {
    const configId = attempt(() => C_ClassTalents.GetActiveConfigID());
    const treeId = configId !== undefined ? attempt(() => C_Traits.GetConfigInfo(configId)?.treeIDs[0]) : undefined;
    if (treeId === undefined) return undefined;
    const name = attempt(() => C_Traits.GetGroupDisplayInfoByTreeID(treeId)?.[tree - 1]?.displayName);
    return isReadable(name) && type(name) === "string" && name !== "" ? (name as string) : undefined;
}

// The names of the class's talent trees, as the client gives them, in the player's language.
import { attemptMulti } from "./protected-call.utils";
import { isReadable } from "./secret-value.utils";

/** The name of the talent tree at this place (1 to 3: a paladin's Holy, Protection, Retribution); undefined when the client gives none. */
export function readTalentTreeName(tree: number): string | undefined {
    const [didSucceed, specId, name] = attemptMulti(() => C_SpecializationInfo.GetSpecializationInfo(tree));
    if (!didSucceed || specId === undefined || specId === 0 || !isReadable(name) || type(name) !== "string" || name === "")
        return undefined;
    return name as string;
}

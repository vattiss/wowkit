// A profile renamed: the account keeps its old name pointing at the new one, as another character's own data still names
// it the old way. That character follows the names to its profile at its next login. A chain of renames is followed
// (A, then B, then C), a loop is not.

/** The account's map of a renamed profile's old name to its new one. */
export interface ProfileRenames {
    [oldName: string]: string | undefined;
}

/** How many renames a name is followed through at most: a loop ends there. */
const MOST_RENAMES = 10;

/** The name a character's profile has now: the one it names, or where its renames lead, while no profile has that name. */
export function resolveRenames(
    profiles: { [name: string]: unknown },
    renames: ProfileRenames | undefined,
    name: string | undefined,
): string | undefined {
    let current = name;
    for (let step = 0; step < MOST_RENAMES && current !== undefined && profiles[current] === undefined; step++) {
        const next = renames?.[current];
        if (next === undefined) break;
        current = next;
    }
    return current;
}

/** A profile made under a name it had before a rename is a new one: a character naming it the old way stays on it. */
export function forgetRename(renames: ProfileRenames | undefined, name: string): void {
    if (renames !== undefined) renames[name] = undefined;
}

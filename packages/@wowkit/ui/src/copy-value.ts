// A deep copy of a saved value, for the profiles: kept apart from the table it was copied from.
/** A copy of a saved value, its tables too: a profile copied is changed apart from the one it came from. */
export function copyValue(value: unknown): unknown {
    if (type(value) !== "table") return value;
    const copy: Record<string, unknown> = {};
    for (const [key, inner] of pairs(value as object)) copy[key as string] = copyValue(inner);
    return copy;
}

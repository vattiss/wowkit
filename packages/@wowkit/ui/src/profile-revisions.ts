// Which version of a profile a character's copy for older builds is of. Each change of a profile gives it a new number,
// unique in the account; the copy left at a logout notes the number of the profile it was made of. At the next login
// the copy goes back into the profile only while the profile still has that number: changed since by an older build
// alone, on that very character. Changed on another character meanwhile (a shared profile, an import replacing it), the
// copy is out of date and is dropped, so it cannot undo that change.

/** What the account keeps of the numbers, beside its profiles. */
export interface RevisionsTable {
    /** Each profile's number, by its name; none for a profile not changed since this was kept. */
    profileRevisions?: { [name: string]: number | undefined };
    /** The last number given: each new one is the next. */
    lastProfileRevision?: number;
}

/** Where a character's data notes the number of the profile its copy was made of. */
export const COPY_REVISION_KEY = "profileCopyRevision";

/** The profile has changed: it takes a new number; the number. */
export function updateRevision(account: RevisionsTable, name: string): number {
    const revision = (account.lastProfileRevision ?? 0) + 1;
    account.lastProfileRevision = revision;
    (account.profileRevisions ??= {})[name] = revision;
    return revision;
}

/** The profile's number, given one first if it has none yet. */
export function readRevision(account: RevisionsTable, name: string): number {
    return account.profileRevisions?.[name] ?? updateRevision(account, name);
}

/** The profile's number moves with it to its new name; undefined as the new name drops it (deleted). */
export function setRevisionName(account: RevisionsTable, from: string, to: string | undefined): void {
    const revisions = account.profileRevisions;
    if (revisions === undefined) return;
    if (to !== undefined) revisions[to] = revisions[from];
    revisions[from] = undefined;
}

/**
 * Is a copy of this number of the profile as it is now? A copy that notes none is of a build before the numbers, and is
 * taken, as it was then.
 */
export function isCopyCurrent(account: RevisionsTable, name: string, copyRevision: unknown): boolean {
    return copyRevision === undefined || copyRevision === account.profileRevisions?.[name];
}

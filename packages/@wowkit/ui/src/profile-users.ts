// Who is on which profile, as the account's data says: each character's entry names its profile and who it is, written at
// its every login. A character deleted in the game is still there, as the account cannot tell.
import { buildCharacterName, describeCharacter, UNKNOWN_CHARACTER, type CharacterInfo } from "./character-identity";

/** Where a character's entry in the account's data says who it is (name, realm, race, class). */
export const ABOUT_KEY = "about";
/** Where a character's data names its profile. */
export const PROFILE_KEY = "profileName";

/** The account's entries of the characters, by GUID. */
type CharacterEntries = { [key: string]: Record<string, unknown> | undefined } | undefined;

/** A character on a profile, as the Profiles window names it. */
export interface ProfileUser {
    /** "Castor Stormlight": the name with its surname. */
    name: string;
    /** "Castor Stormlight - Forever (Gnome Priest, Normal)": what tells it apart from another of the same name. */
    description: string;
    isThisCharacter: boolean;
}

/** The characters on the profile of this name, in order of their names; `thisKey` the GUID of the character playing. */
export function findProfileUsers(characters: CharacterEntries, name: string, thisKey: string): ProfileUser[] {
    const users: ProfileUser[] = [];
    for (const [key, entry] of pairs(characters ?? {})) {
        const about = entry?.[ABOUT_KEY] as CharacterInfo | undefined;
        if (entry?.[PROFILE_KEY] !== name || about === undefined) continue;
        users.push({
            name: buildCharacterName({ ...about, realm: "" }),
            description: describeCharacter(about),
            isThisCharacter: key === thisKey,
        });
    }
    table.sort(users, (a, b) => a.description < b.description);
    return users;
}

/** Which profile each character is on, by "Name - Realm" (UnitName and GetRealmName, as WagoUI names a character). */
export function findProfileAssignments(characters: CharacterEntries): { [character: string]: string } {
    const assignments: { [character: string]: string } = {};
    for (const [, entry] of pairs(characters ?? {})) {
        const about = entry?.[ABOUT_KEY] as CharacterInfo | undefined;
        const profile = entry?.[PROFILE_KEY];
        if (about === undefined || type(profile) !== "string") continue;
        assignments[`${about.name} - ${about.realm}`] = profile as string;
    }
    return assignments;
}

/** Every character the account keeps, by name: "Castor Stormlight (Gnome Priest, Normal)", in order of the names. */
export function listCharacterLabels(characters: CharacterEntries): { key: string; label: string }[] {
    const listed: { key: string; label: string }[] = [];
    for (const [key, entry] of pairs(characters ?? {})) {
        const about = entry?.[ABOUT_KEY] as CharacterInfo | undefined;
        // An entry an earlier build wrote may lack what came later (the surname, the ruleset)
        if (about !== undefined) listed.push({ key: key as string, label: describeCharacter({ ...UNKNOWN_CHARACTER, ...about }) });
    }
    table.sort(listed, (a, b) => a.label < b.label);
    return listed;
}

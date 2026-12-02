// The profiles of an account, by fuzzing: a few characters log in by turns, each with what it saved last time, and do
// what the Profiles window offers at random: switch, start a new profile (empty or a copy), rename, copy from another,
// reset, delete, import a profile as a new one, pick the profile of new characters; now and then a new character comes.
// After every login each character is on a profile that exists, the account says so, the profile of new characters
// exists, no profile holds a character's own settings, and each character's own setting is still its own.
// Each case is played from its seed: a failure names it, to be played again.
import { createRandom, createWorld, describe, expect, it, playAs, PRIEST, type Random, type World } from "@wowkit/test-kit";
import { exportString, importAsNew, answer } from "./profile-share.helpers";
import { openProfilesWindow } from "./profiles.helpers";

const CASES = 10;
const SESSIONS = 18;
const NAMES = ["Raid", "Solo", "Main", "Alt", "PvP"];
/** Settings of a character's own: never in a profile. */
const OWN_KEYS = ["isDisabled", "isTableAdvanced", "tableTab", "addedSpells", "profileName", "buffDurations", "cooldownLengths"];

interface Character {
    guid: string;
    name: string;
    /** Its own setting, told apart from the others': it must stay its own whatever happens to the profiles. */
    isTableAdvanced: boolean;
    /** What it saved at its last logout; none: it never played. */
    saved?: Record<string, unknown>;
}

interface Account {
    data?: Record<string, unknown>;
    /** The profile each character must be on at its next login, by GUID; none when nobody can say (its profile deleted). */
    expected: Record<string, string | undefined>;
}

type Profiles = Record<string, Record<string, unknown> | undefined>;

/** One session of a character: it logs in on the account, as it saved itself. */
function login(character: Character, account: Account): World {
    const isNew = character.saved === undefined;
    const data = account.data;
    const world = createWorld(
        (state) => {
            playAs(state, PRIEST);
            state.playerGuid = character.guid;
            state.playerName = character.name;
            state.accountSaved = data;
        },
        isNew ? undefined : character.saved,
        { isNewCharacter: isNew },
    );
    world.advance(1);
    // A new one sets its own setting once (as the table's Advanced button does), the others find it saved
    if (isNew) {
        const own = (_G as unknown as Record<string, Record<string, unknown> | undefined>).GlowingBarsCharDB;
        if (own !== undefined) own.isTableAdvanced = character.isTableAdvanced;
    }
    return world;
}

/** The session ends: the logout leaves its data, as the game saves it. */
function logout(world: World, character: Character, account: Account): void {
    world.fire("PLAYER_LOGOUT");
    character.saved = copyData((_G as unknown as Record<string, unknown>).GlowingBarsCharDB) as Record<string, unknown>;
    account.data = world.getAccountSaved();
}

function copyData(value: unknown): unknown {
    if (type(value) !== "table") return value;
    const copy: Record<string, unknown> = {};
    for (const [key, each] of pairs(value as object)) copy[key as string] = copyData(each);
    return copy;
}

function readProfiles(world: World): Profiles {
    return ((world.getAccountSaved() as { profiles?: Profiles }).profiles ?? {}) as Profiles;
}

/** One thing the Profiles window offers, at random; its words. */
function act(world: World, random: Random): string {
    const profiles = Object.keys(readProfiles(world));
    const other = random.pickOne(profiles);
    const name = `${random.pickOne(NAMES)}${random.pickIndex(3)}`;
    const kind = random.pickIndex(8);
    if (kind === 0) world.setOption("activeProfile", other);
    else if (kind === 1) world.setOption("newProfile", random.isChance(0.5) ? `copy:${name}` : name);
    else if (kind === 2) world.setOption("renameProfile", name);
    else if (kind === 3) world.setOption("copyProfile", other);
    else if (kind === 4) world.setOption("resetProfile", undefined);
    else if (kind === 5) world.setOption("deleteProfile", other);
    else if (kind === 6) importAsNew(world, exportString(world));
    else world.setOption("newCharacters", random.isChance(0.3) ? "" : other);
    // Says yes to whatever it asks (Use, Start, Copy, Reset, Delete, Import)
    for (const yes of ["Use", "Start", "Copy", "Reset", "Delete", "Import"]) answer(world, yes);
    return ["switch", "new", "rename", "copy", "reset", "delete", "import", "new characters"][kind]!;
}

/**
 * What a session did to who is on which profile: the character's own (a switch, a new profile), a rename (every character
 * on the old name follows), a delete (whoever was on it, nobody can say).
 */
function noteChanges(world: World, character: Character, account: Account, before: string, profilesBefore: string[]): void {
    const profiles = readProfiles(world);
    const after = world.getSavedSettings()?.profileName as string;
    const isRenamed = after !== before && profiles[before] === undefined && !profilesBefore.includes(after);
    for (const [guid, expected] of pairs(account.expected)) {
        if (isRenamed && expected === before) account.expected[guid as string] = after;
        else if (expected !== undefined && profiles[expected as string] === undefined) account.expected[guid as string] = undefined;
    }
    account.expected[character.guid] = after;
}

/** What is wrong with the profile the character is on, if anything: none, another than expected, the account says another. */
function findProfileWrong(world: World, character: Character, expected: string | undefined): string | undefined {
    const profiles = readProfiles(world);
    const account = world.getAccountSaved() as { characters?: Record<string, { profileName?: string }>; newCharacterProfile?: string };
    const profileName = world.getSavedSettings()?.profileName as string | undefined;
    if (profileName === undefined || profiles[profileName] === undefined)
        return `${character.name} on no profile (${tostring(profileName)})`;
    if (expected !== undefined && profileName !== expected) return `${character.name} on ${profileName}, not ${expected}`;
    if (account.characters?.[character.guid]?.profileName !== profileName) return `the account says another profile for ${character.name}`;
    if (account.newCharacterProfile !== undefined && profiles[account.newCharacterProfile] === undefined)
        return "new characters' profile gone";
    return undefined;
}

/** What is wrong with the settings of a character's own, if anything: one in a profile, or the character's moved. */
function findOwnWrong(world: World, character: Character): string | undefined {
    for (const [name, profile] of pairs(readProfiles(world))) {
        const own = OWN_KEYS.find((key) => profile?.[key] !== undefined);
        if (own !== undefined) return `${own} in the profile ${name as string}`;
    }
    if (world.getSavedSettings()?.isTableAdvanced !== character.isTableAdvanced) return `${character.name}'s own setting moved`;
    return undefined;
}

/** What is wrong after a login, if anything. */
function findWrong(world: World, character: Character, expected: string | undefined): string | undefined {
    return findProfileWrong(world, character, expected) ?? findOwnWrong(world, character);
}

describe("the profiles of an account, by fuzzing", () => {
    it("keep every character on a profile that exists, and its own settings its own, whatever is done to them", () => {
        const wrong: string[] = [];
        for (let seed = 1; seed <= CASES && wrong.length < 3; seed++) {
            const random = createRandom(seed * 67867967);
            const characters: Character[] = [
                { guid: "Player-1-A", name: "Anna", isTableAdvanced: true },
                { guid: "Player-1-B", name: "Bob", isTableAdvanced: false },
                { guid: "Player-1-C", name: "Cid", isTableAdvanced: true },
            ];
            const account: Account = { expected: {} };
            const steps: string[] = [];
            for (let session = 0; session < SESSIONS && wrong.length < 3; session++) {
                // Now and then a character never seen comes
                if (random.isChance(0.1))
                    characters.push({ guid: `Player-1-N${session}`, name: `New${session}`, isTableAdvanced: random.isChance(0.5) });
                const character = random.pickOne(characters);
                const world = login(character, account);
                const problem = findWrong(world, character, account.expected[character.guid]);
                if (problem !== undefined) wrong.push(`#${seed}: ${steps.join(", ")} | ${character.name} logs in -> ${problem}`);
                const before = world.getSavedSettings()?.profileName as string;
                const profilesBefore = Object.keys(readProfiles(world));
                openProfilesWindow(world);
                steps.push(`${character.name} ${act(world, random)}`);
                noteChanges(world, character, account, before, profilesBefore);
                logout(world, character, account);
            }
        }
        expect(`${wrong.length} wrong: ${wrong.join(" || ")}`).toBe("0 wrong: ");
    });
});

// Naming profiles in the Profiles window: a new one, empty or a copy of the active one, that the character goes on after a
// question and a reload; and the active one renamed, for every character on it. Another character's own data names it the
// old way until its next login, which follows the rename, also through a chain of them.
import { createWorld, describe, expect, it, playAs, PRIEST, reloadWorld, type World } from "@wowkit/test-kit";
import { openProfilesWindow } from "./profiles.helpers";

const ANNA = { guid: "Player-1-A", name: "Anna", profile: "Anna - Forever (Human Priest)" };
const BOB = { guid: "Player-1-B", name: "Bob", profile: "Bob - Forever (Human Priest)" };

type Profiles = Record<string, Record<string, unknown> | undefined>;

function login(who: { guid: string; name: string }, saved: Record<string, unknown>, accountSaved?: unknown): World {
    const world = createWorld((state) => {
        playAs(state, PRIEST);
        state.playerGuid = who.guid;
        state.playerName = who.name;
        state.accountSaved = accountSaved as Record<string, unknown> | undefined;
    }, saved);
    world.advance(1);
    return world;
}

const readProfiles = (world: World) => ((world.getAccountSaved() as { profiles?: Profiles }).profiles ?? {}) as Profiles;

function answer(world: World, text: string): void {
    const box = world.frames.find((frame) => frame.name === "GlowingBarsProfilesQuestion");
    const button = world.frames.find((frame) => frame.parent === box && frame.text === text && frame.isShown);
    button?.scripts.OnClick!(button);
}

/** Bob, on his own profile, starts a new one of this name ("copy:" for a copy), says yes, and reloads. */
function startNew(value: string): World {
    const bob = login(BOB, { messageSize: 120 });
    openProfilesWindow(bob);
    bob.setOption("newProfile", value);
    answer(bob, "Start");
    const reloaded = reloadWorld(bob);
    reloaded.advance(1);
    return reloaded;
}

/** Anna, then Bob on Anna's profile, his window open. */
function shareAnnas(): World {
    const anna = login(ANNA, { messageSize: 110 });
    const bob = login(BOB, { profileName: ANNA.profile }, anna.getAccountSaved());
    openProfilesWindow(bob);
    return bob;
}

describe("a new profile", () => {
    it("starts empty, with the defaults, and the character goes on it; its old profile stays", () => {
        const bob = startNew("Raid");
        expect(bob.getSavedSettings()?.profileName).toBe("Raid");
        expect(bob.getSavedSettings()?.messageSize).toBe(100);
        expect(readProfiles(bob)[BOB.profile]?.messageSize).toBe(120);
    });

    it("starts as a copy of the active one", () => {
        const bob = startNew("copy:Raid");
        expect(bob.getSavedSettings()?.profileName).toBe("Raid");
        expect(bob.getSavedSettings()?.messageSize).toBe(120);
    });

    it("is not made with no name, nor with one taken: the chat says why, nothing is asked", () => {
        for (const [value, words] of [
            ["  ", "Type a name"],
            [BOB.profile, "already exists"],
        ]) {
            const bob = login(BOB, { messageSize: 120 });
            openProfilesWindow(bob);
            bob.setOption("newProfile", value);
            expect(bob.chat.some((line) => line.includes(words!))).toBe(true);
            expect(Object.keys(readProfiles(bob)).length).toBe(1);
        }
    });
});

describe("a long name", () => {
    it("is cut between letters, never inside one of several bytes", () => {
        // 47 bytes of one, then a letter of two: the cut at 48 bytes would split it
        const long = `${string.rep("a", 47)}жж`;
        const bob = startNew(long);
        expect(bob.getSavedSettings()?.profileName).toBe(string.rep("a", 47));
        const cyrillic = string.rep("ж", 30);
        expect(startNew(cyrillic).getSavedSettings()?.profileName).toBe(string.rep("ж", 24));
    });
});

describe("renaming the active profile", () => {
    it("names it anew for every character on it, with no reload", () => {
        const bob = shareAnnas();
        bob.setOption("renameProfile", "Shared");
        expect(readProfiles(bob).Shared?.messageSize).toBe(110);
        expect(readProfiles(bob)[ANNA.profile]).toBe(undefined);
        expect(bob.getSavedSettings()?.profileName).toBe("Shared");
        expect(bob.chat.some((line) => line.includes("The profile is now Shared"))).toBe(true);
    });

    it("is followed by another character on it at its next login, also through a chain of renames", () => {
        const bob = shareAnnas();
        bob.setOption("renameProfile", "One");
        bob.setOption("renameProfile", "Two");
        // Anna's own data still names her profile the first way
        const anna = login(ANNA, { profileName: ANNA.profile }, bob.getAccountSaved());
        expect(anna.getSavedSettings()?.profileName).toBe("Two");
        expect(anna.getSavedSettings()?.messageSize).toBe(110);
        expect(Object.keys(readProfiles(anna)).length).toBe(1);
    });

    it("refuses a name taken", () => {
        const bob = login(BOB, { messageSize: 120 }, login(ANNA, {}).getAccountSaved());
        openProfilesWindow(bob);
        bob.setOption("renameProfile", ANNA.profile);
        expect(bob.chat.some((line) => line.includes("already exists"))).toBe(true);
        expect(bob.getSavedSettings()?.profileName).toBe(BOB.profile);
    });
});

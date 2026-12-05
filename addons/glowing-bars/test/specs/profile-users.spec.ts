// Which character is on which profile (the profile management's first steps): the account keeps it at every login, so the
// Profiles window can say who shares the active profile, and the question of a delete names whom it leaves without theirs.
// A character switches to another profile (asked first, then reloaded), and shares it: a change on one reaches the other.
import { createWorld, describe, expect, it, playAs, PRIEST, reloadWorld, type World } from "@wowkit/test-kit";
import { isOfferingReload, openProfilesWindow } from "./profiles.helpers";

const ANNA_FOREVER_HUMAN_PRIEST = "Anna - Forever (Human Priest)";

const ANNA = { guid: "Player-1-A", name: "Anna", profile: ANNA_FOREVER_HUMAN_PRIEST };
const BOB = { guid: "Player-1-B", name: "Bob", profile: "Bob - Forever (Human Priest)" };

type Characters = Record<string, { profileName?: string } | undefined>;

/** A priest of this name and GUID logs in, with what it saved, on the account as another login left it. */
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

function readCharacters(world: World): Characters {
    return ((world.getAccountSaved() as { characters?: Characters } | undefined)?.characters ?? {}) as Characters;
}

/** The Used by row of the open window: shown or not, its button's words, and its list (this character marked "*"). */
function readUsedBy(world: World): { isShown: boolean; text?: string; listed: string[] } {
    const row = world.frames.find((frame) => frame.fontStrings.some((text) => text.text === "Used by"));
    const button = world.frames.find((frame) => frame.parent === row && frame.frameType === "Button");
    if (row === undefined || button === undefined || !row.isShown) return { isShown: false, listed: [] };
    const listed = world.openMenu(button).map((choice) => (choice.isChosen() ? `*${choice.label}` : choice.label));
    return { isShown: true, text: button.text, listed };
}

describe("which character is on which profile", () => {
    it("is kept in the account at every login, for each character", () => {
        const anna = login(ANNA, { messageSize: 110 });
        const bob = login(BOB, { messageSize: 120 }, anna.getAccountSaved());
        expect(readCharacters(bob)[ANNA.guid]?.profileName).toBe(ANNA.profile);
        expect(readCharacters(bob)[BOB.guid]?.profileName).toBe(BOB.profile);
    });

    it("lists who shares the active profile in the Profiles window", () => {
        const anna = login(ANNA, { messageSize: 110 });
        // Bob's own data names Anna's profile
        const bob = login(BOB, { profileName: ANNA.profile }, anna.getAccountSaved());
        expect(bob.getSavedSettings()?.messageSize).toBe(110);
        openProfilesWindow(bob);
        expect(readUsedBy(bob)).toEqual({
            isShown: true,
            text: "2 characters",
            listed: [ANNA_FOREVER_HUMAN_PRIEST, "*Bob - Forever (Human Priest)"],
        });
    });

    it("is not shown for a profile of one's own", () => {
        const anna = login(ANNA, {});
        openProfilesWindow(anna);
        expect(readUsedBy(anna).isShown).toBe(false);
    });

    it("lists a character by its surname too, in the list and in the question of a delete", () => {
        const account = login(ANNA, { messageSize: 110 }).getAccountSaved() as Record<string, unknown>;
        const bob = createWorld(
            (state) => {
                playAs(state, PRIEST);
                state.playerGuid = BOB.guid;
                state.playerName = BOB.name;
                state.surname = "Stormlight";
                state.accountSaved = account;
            },
            { profileName: ANNA.profile },
        );
        bob.advance(1);
        openProfilesWindow(bob);
        expect(readUsedBy(bob).listed).toEqual([ANNA_FOREVER_HUMAN_PRIEST, "*Bob Stormlight - Forever (Human Priest)"]);
        const carl = login({ guid: "Player-1-C", name: "Carl" }, {}, bob.getAccountSaved());
        openProfilesWindow(carl);
        carl.setOption("deleteProfile", ANNA.profile);
        const box = carl.frames.find((frame) => frame.name === "GlowingBarsProfilesQuestion");
        expect(box?.fontStrings.some((text) => text.text?.includes("Used by Anna, Bob Stormlight:") === true)).toBe(true);
    });

    it("names the characters a delete leaves without their profile", () => {
        const bob = login(BOB, { messageSize: 120 });
        const anna = login(ANNA, { messageSize: 110 }, bob.getAccountSaved());
        openProfilesWindow(anna);
        anna.setOption("deleteProfile", BOB.profile);
        const box = anna.frames.find((frame) => frame.name === "GlowingBarsProfilesQuestion");
        expect(box?.fontStrings.some((text) => text.text?.includes("Used by Bob") === true)).toBe(true);
    });
});

/** Answers the Profiles window's question with this button. */
function answer(world: World, text: string): void {
    const box = world.frames.find((frame) => frame.name === "GlowingBarsProfilesQuestion");
    const button = world.frames.find((frame) => frame.parent === box && frame.text === text)!;
    button.scripts.OnClick!(button);
}

type Profiles = Record<string, Record<string, unknown> | undefined>;
const readProfiles = (world: World) => ((world.getAccountSaved() as { profiles?: Profiles }).profiles ?? {}) as Profiles;

describe("switching the active profile", () => {
    /** Anna on her profile, then Bob on his, then Bob switches to Anna's (said yes to). */
    function switchBob(): World {
        const anna = login(ANNA, { messageSize: 110 });
        const bob = login(BOB, { messageSize: 120 }, anna.getAccountSaved());
        openProfilesWindow(bob);
        bob.setOption("activeProfile", ANNA.profile);
        answer(bob, "Use");
        return bob;
    }

    it("puts the character on it from the reload, its own profile kept, the other's settings untouched", () => {
        const bob = switchBob();
        expect(isOfferingReload(bob)).toBe(true);
        // Until the reload, the window already says Bob is on Anna's profile
        expect(readUsedBy(bob).text).toBe("2 characters");
        const reloaded = reloadWorld(bob);
        reloaded.advance(1);
        expect(reloaded.getSavedSettings()?.profileName).toBe(ANNA.profile);
        expect(reloaded.getSavedSettings()?.messageSize).toBe(110);
        // The copy left at the reload's logout did not carry Bob's settings into Anna's profile
        expect(readProfiles(reloaded)[ANNA.profile]?.messageSize).toBe(110);
        expect(readProfiles(reloaded)[BOB.profile]?.messageSize).toBe(120);
        expect(readCharacters(reloaded)[BOB.guid]?.profileName).toBe(ANNA.profile);
    });

    it("shares it: a change on one character reaches the other", () => {
        const bob = reloadWorld(switchBob());
        bob.advance(1);
        bob.setOption("messageSize", 150);
        // Anna's own data names her profile, as the game keeps it
        const anna = login(ANNA, { profileName: ANNA.profile }, bob.getAccountSaved());
        expect(anna.getSavedSettings()?.messageSize).toBe(150);
    });

    it("changes nothing until asked: Cancel leaves the character where it is", () => {
        const anna = login(ANNA, { messageSize: 110 });
        const bob = login(BOB, { messageSize: 120 }, anna.getAccountSaved());
        openProfilesWindow(bob);
        bob.setOption("activeProfile", ANNA.profile);
        answer(bob, "Cancel");
        const reloaded = reloadWorld(bob);
        reloaded.advance(1);
        expect(reloaded.getSavedSettings()?.profileName).toBe(BOB.profile);
        expect(reloaded.getSavedSettings()?.messageSize).toBe(120);
    });
});

describe("the profile new characters start on", () => {
    const CID = { guid: "Player-1-C", name: "Cid", profile: "Cid - Forever (Human Priest)" };

    /** Anna picks this for new characters (her window's row), then Cid logs in for the first time. */
    function pickThenNewCharacter(value: string): World {
        const anna = login(ANNA, { messageSize: 110 });
        openProfilesWindow(anna);
        anna.setOption("newCharacters", value);
        // Read before the new world clears the globals of the last one
        const account = anna.getAccountSaved() as Record<string, unknown>;
        const cid = createWorld(
            (state) => {
                playAs(state, PRIEST);
                state.playerGuid = CID.guid;
                state.playerName = CID.name;
                state.accountSaved = account;
            },
            undefined,
            { isNewCharacter: true },
        );
        cid.advance(1);
        return cid;
    }

    it("is the one picked: a new character goes on it and shares it", () => {
        const cid = pickThenNewCharacter(ANNA.profile);
        expect(cid.getSavedSettings()?.profileName).toBe(ANNA.profile);
        expect(cid.getSavedSettings()?.messageSize).toBe(110);
        expect(readCharacters(cid)[CID.guid]?.profileName).toBe(ANNA.profile);
    });

    it("is one of its own with Their own, as by default", () => {
        expect(pickThenNewCharacter("").getSavedSettings()?.profileName).toBe(CID.profile);
    });

    it("leaves a character saved before alone: it keeps what it had in a profile of its own", () => {
        const anna = login(ANNA, { messageSize: 110 });
        openProfilesWindow(anna);
        anna.setOption("newCharacters", ANNA.profile);
        const bob = login(BOB, { messageSize: 120 }, anna.getAccountSaved());
        expect(bob.getSavedSettings()?.profileName).toBe(BOB.profile);
        expect(bob.getSavedSettings()?.messageSize).toBe(120);
    });

    it("follows its profile's rename, and ends with its delete", () => {
        const anna = login(ANNA, { messageSize: 110 });
        const bob = login(BOB, { messageSize: 120 }, anna.getAccountSaved());
        openProfilesWindow(bob);
        bob.setOption("newCharacters", BOB.profile);
        bob.setOption("renameProfile", "Main");
        const account = bob.getAccountSaved() as { newCharacterProfile?: string };
        expect(account.newCharacterProfile).toBe("Main");
        const back = login(ANNA, { profileName: ANNA.profile }, bob.getAccountSaved());
        openProfilesWindow(back);
        back.setOption("deleteProfile", "Main");
        answer(back, "Delete");
        expect((back.getAccountSaved() as { newCharacterProfile?: string }).newCharacterProfile).toBe(undefined);
    });
});

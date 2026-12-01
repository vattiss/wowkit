// Which character is on which profile (the profile management's first step): the account keeps it at every login, so the
// Profiles window can say who shares the active profile, and the question of a delete names whom it leaves without theirs.
import { createWorld, describe, expect, it, playAs, PRIEST, type World } from "@wowkit/test-kit";
import { openProfilesWindow } from "./profiles.helpers";

const ANNA = { guid: "Player-1-A", name: "Anna", profile: "Anna - Forever (Human Priest)" };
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

/** The text of a row of the open window, by its label. */
function readRow(world: World, label: string): string | undefined {
    const row = world.frames.find((frame) => frame.fontStrings.some((text) => text.text === label));
    return row?.fontStrings.find((text) => text.text !== label)?.text;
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
        expect(readRow(bob, "Used by")).toBe("Anna, Bob");
    });

    it("names the characters a delete leaves without their profile", () => {
        const bob = login(BOB, { messageSize: 120 });
        const anna = login(ANNA, { messageSize: 110 }, bob.getAccountSaved());
        openProfilesWindow(anna);
        anna.setOption("deleteProfile", BOB.profile);
        const box = anna.frames.find((frame) => frame.name === "GlowingBarsProfilesQuestion");
        expect(box?.fontStrings.some((text) => text.text?.includes("Bob use it") === true)).toBe(true);
    });
});

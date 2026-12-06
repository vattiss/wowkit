// Going back to a build before profiles (4.4.0), and forward again: each logout leaves a copy of the profile's settings,
// and of the spells the character added, in its own saved data, where an older build reads them. At the next login that
// copy goes back into the profile, with what the older build changed; not into the account's lists, which another
// character may have changed meanwhile; nor the profile's copy, when another character changed the profile since. A build
// of the old proc rules (4.9 or before) still finds them, and the Debuffs tab's beta switch, after this one converted them.
import { createWorld, describe, expect, it, playAs, PRIEST, type World } from "@wowkit/test-kit";

type Table = Record<string, unknown>;

/** The test kit's player GUID, and the name of its own profile. */
const GUID = "Player-1-00000001";
const OWN_PROFILE = "Me - Forever (Human Priest)";
const BASH_ADDED = { id: 72, reminderType: "readyCooldown" };
/** A priest's own proc rule of an older build (Smite in range), and a built-in one switched off, by its key. */
const OLD_RULE = { spellId: 585, kind: "inRange", result: "glow", priority: 1 };
const OLD_RULE_OFF = "20271:targetType:6";

function login(saved: Table | undefined, accountSaved?: Table): World {
    const world = createWorld((state) => {
        playAs(state, PRIEST);
        state.accountSaved = accountSaved;
    }, saved);
    world.advance(1);
    return world;
}

/** What the game saves of the character at a logout: its own data, as an older build finds it. */
function logOut(world: World): Table {
    world.fire("PLAYER_LOGOUT");
    return (_G as unknown as Record<string, Table>).GlowingBarsCharDB!;
}

const readAccount = (world: World) =>
    world.getAccountSaved() as { profiles: Record<string, Table>; characters: Record<string, Table | undefined> };

describe("a build from before profiles, after this one", () => {
    it("finds the character's settings and added spells where it kept them", () => {
        const world = login({ messageSize: 150, addedSpells: [BASH_ADDED] });
        const saved = logOut(world);
        expect(saved.messageSize).toBe(150);
        expect(saved.addedSpells).toEqual([BASH_ADDED]);
    });

    it("finds a setting changed at the logout after the copy was made (an onLogout hook comes after it)", () => {
        const world = login({});
        const saved = logOut(world);
        world.setOption("showTooltipIds", true);
        expect(saved.showTooltipIds).toBe(true);
    });
});

describe("a build of the old proc rules and the Debuffs tab's beta switch (4.9 or before), after this one", () => {
    const OLD_SETTINGS = { procRules: [OLD_RULE], disabledProcRules: { [OLD_RULE_OFF]: true }, shouldUseDebuffs: true };
    const readOld = (settings: Table | undefined) => [settings?.procRules, settings?.disabledProcRules, settings?.shouldUseDebuffs];

    it("finds them as they were, once this one converted them: in the profile, and in the character's copy", () => {
        const world = login({ ...OLD_SETTINGS, shouldUseProcRules: true, isDebuffBetaOver: false });
        const rows = world.getSavedSettings()!.procRows as { isConverted: boolean; own: unknown[] };
        expect([rows.isConverted, rows.own.length]).toEqual([true, 1]);
        const saved = logOut(world);
        const expected = readOld(OLD_SETTINGS);
        expect(readOld(readAccount(world).profiles[OWN_PROFILE])).toEqual(expected);
        expect(readOld(saved)).toEqual(expected);
    });
});

describe("this build again, after an older one", () => {
    it("keeps what the older build changed of the profile's settings", () => {
        const world = login({ messageSize: 150 });
        const saved = logOut(world);
        // The older build changes a setting where it keeps it
        saved.messageSize = 120;
        const again = login(saved, readAccount(world));
        expect(again.getSavedSettings()?.messageSize).toBe(120);
        expect(readAccount(again).profiles[OWN_PROFILE]?.messageSize).toBe(120);
        // In the profile again, not left in the character's own data as well
        expect((_G as unknown as Record<string, Table>).GlowingBarsCharDB!.messageSize).toBe(undefined);
    });

    it("does not bring back an added spell another character deleted from all of them meanwhile", () => {
        const world = login({ addedSpells: [BASH_ADDED] });
        const saved = logOut(world);
        const account = readAccount(world);
        account.characters[GUID]!.addedSpells = [];
        const again = login(saved, account);
        expect(again.getSavedSettings()?.addedSpells).toEqual([]);
    });
});

describe("the copy of a profile two characters share", () => {
    const ANNA = { guid: "Player-1-A", name: "Anna", profile: "Anna - Forever (Human Priest)" };

    /** Anna logs in on her profile and out again; Bob, on the account she left, goes on her profile. */
    function shareAnnasProfile(): { annaSaved: Table; bob: World } {
        const anna = createWorld(
            (state) => {
                playAs(state, PRIEST);
                state.playerGuid = ANNA.guid;
                state.playerName = ANNA.name;
            },
            { messageSize: 110 },
        );
        anna.advance(1);
        const annaSaved = { ...logOut(anna) };
        const bob = login({}, readAccount(anna));
        (_G as unknown as { GlowingBarsAPI: { SetProfile(name: string): void } }).GlowingBarsAPI.SetProfile(ANNA.profile);
        return { annaSaved, bob };
    }

    function loginAnna(saved: Table, account: Table): World {
        const world = createWorld((state) => {
            playAs(state, PRIEST);
            state.playerGuid = ANNA.guid;
            state.playerName = ANNA.name;
            state.accountSaved = account;
        }, saved);
        world.advance(1);
        return world;
    }

    it("does not undo at her next login what the other character changed meanwhile", () => {
        const { annaSaved, bob } = shareAnnasProfile();
        const bobAgain = login(logOut(bob), readAccount(bob));
        bobAgain.setOption("messageSize", 150);
        logOut(bobAgain);
        const anna = loginAnna(annaSaved, readAccount(bobAgain));
        expect(anna.getSavedSettings()?.messageSize).toBe(150);
        expect(readAccount(anna).profiles[ANNA.profile]?.messageSize).toBe(150);
    });

    it("does not undo what an import replacing the profile brought (WagoUI updating its pack)", () => {
        const { annaSaved, bob } = shareAnnasProfile();
        const text = `GB1:${C_EncodingUtil.SerializeCBOR({ kind: "GlowingBarsProfile", format: 1, name: "Pack", settings: { messageSize: 140 } })}`;
        const api = (_G as unknown as { GlowingBarsAPI: { ImportProfile(text: string, name: string): boolean } }).GlowingBarsAPI;
        expect(api.ImportProfile(text, ANNA.profile)).toBe(true);
        logOut(bob);
        expect(loginAnna(annaSaved, readAccount(bob)).getSavedSettings()?.messageSize).toBe(140);
    });

    it("still keeps what an older build changed, when no other character changed the profile", () => {
        const { annaSaved, bob } = shareAnnasProfile();
        logOut(bob);
        annaSaved.messageSize = 120;
        const anna = loginAnna(annaSaved, readAccount(bob));
        expect(anna.getSavedSettings()?.messageSize).toBe(120);
    });

    it("takes a copy left by a build that noted no version of it, as before", () => {
        const world = login({ messageSize: 150 });
        const saved = logOut(world);
        saved.profileCopyRevision = undefined;
        saved.messageSize = 120;
        expect(login(saved, readAccount(world)).getSavedSettings()?.messageSize).toBe(120);
    });
});

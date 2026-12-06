// Strings older builds exported (4.8.2 and 4.9.0-beta.1), imported by this one: their proc rules come in as proc rows,
// made once, with the switches and looks kept; the same imported as a profile of its own and used; the rows exported again
// and imported elsewhere come out the same.
import { createWorld, describe, expect, it, learnSpell, MAGE, playAs, PRIEST, reloadWorld, WARRIOR, type World } from "@wowkit/test-kit";
import { V4_8_MAGE_ADDED_PROCS, V4_9_MAGE_ADDED_PROCS } from "./old-export-mage.saved";
import { V4_8_WARLOCK_PROC_RULES, V4_9_WARLOCK_PROC_RULES } from "./old-export-warlock.saved";
import { V4_8_WARRIOR_OLD_ENGINE, V4_9_WARRIOR_OLD_ENGINE } from "./old-export-warrior.saved";
import { answer, exportString, importAsNew, importIntoMine, makeString } from "./profile-share.helpers";
import { openProfilesWindow } from "./profiles.helpers";

const WARLOCK = { name: "Warlock", token: "WARLOCK", id: 9 };
const SHADOW_BOLT_CDM_ROW = "WARLOCK.shadowBoltCdm";
const V4_8 = "4.8.2";
const V4_9 = "4.9.0-beta.1";
const FIRE_BLAST = 2136;
const SCORCH = 2948;
const SHADOWBURN = 17877;
const CONFLAGRATE = 17962;
const SHADOW_TRANCE = 17941;

interface SavedRows {
    own: { id: string; spellId: number; name?: string; ruleSets: unknown[] }[];
    changed: Record<string, unknown>;
    isConverted: boolean;
}

/** A character of this class with the Profiles window open, before any import. */
function openCharacter(playable: typeof MAGE): World {
    const world = createWorld((state) => playAs(state, playable));
    world.advance(1);
    openProfilesWindow(world);
    return world;
}

/** Imports the string into this character's profile, then reloads, as the game takes the profile in at the next load. */
function importAndReload(world: World, text: string): World {
    importIntoMine(world, text);
    const loaded = reloadWorld(world);
    loaded.advance(1);
    return loaded;
}

function readRows(world: World): SavedRows {
    return world.getSavedSettings()!.procRows as SavedRows;
}

/** The player's own row of this spell and name (none: its row of no name). */
function findOwnRow(world: World, spellId: number, name?: string): SavedRows["own"][number] | undefined {
    return readRows(world).own.find((row) => row.spellId === spellId && row.name === name);
}

describe("an old mage's string with procs added by their IDs", () => {
    for (const [build, data] of [
        [V4_8, V4_8_MAGE_ADDED_PROCS],
        [V4_9, V4_9_MAGE_ADDED_PROCS],
    ] as const) {
        it(`imports from ${build} as rows: a rule's row, an added proc lit while usable, the switches and looks kept`, () => {
            const world = importAndReload(openCharacter(MAGE), makeString(data));
            expect(readRows(world).isConverted).toBe(true);
            expect(findOwnRow(world, FIRE_BLAST)?.ruleSets).toEqual([{ conditions: [{ type: "inRange" }] }]);
            expect(findOwnRow(world, SCORCH)?.ruleSets).toEqual([{ conditions: [{ type: "usable" }] }]);
            expect(readRows(world).own.length).toBe(2);
            const settings = world.getSavedSettings()!;
            expect((settings.enabledSpells as Record<string, boolean>)[String(SCORCH)]).toBe(false);
            expect((settings.spellStyles as Record<string, unknown>)["proc:Fire Blast"]).toEqual({ glowPercent: 50 });
        });
    }
});

describe("an old warlock's string with groups, priorities and No glow rules", () => {
    for (const [build, data] of [
        [V4_8, V4_8_WARLOCK_PROC_RULES],
        [V4_9, V4_9_WARLOCK_PROC_RULES],
    ] as const) {
        it(`imports from ${build} as rows: a No glow rule a NOT in its group, a built-in rule switched off`, () => {
            const world = importAndReload(openCharacter(WARLOCK), makeString(data));
            expect(findOwnRow(world, SHADOWBURN, "finish")?.ruleSets).toEqual([
                {
                    conditions: [
                        { type: "targetHealth", value: 25 },
                        { type: "buff", value: SHADOW_TRANCE, isNot: true },
                    ],
                },
            ]);
            expect(findOwnRow(world, CONFLAGRATE, "stacks")?.ruleSets).toEqual([
                { conditions: [{ type: "buffStacks", value: SHADOW_TRANCE, stacks: 2 }] },
            ]);
            expect(readRows(world).changed[SHADOW_BOLT_CDM_ROW]).toEqual([
                { conditions: [{ type: "buff", value: SHADOW_TRANCE }], isOff: true },
            ]);
            const settings = world.getSavedSettings()!;
            expect((settings.enabledSpells as Record<string, boolean>)["group:Conflagrate:stacks"]).toBe(false);
            expect((settings.spellStyles as Record<string, unknown>)["proc:Shadowburn (finish)"]).toEqual({ glowPercent: 80 });
        });
    }
});

describe("an old warrior's string on the old engine", () => {
    for (const [build, data] of [
        [V4_8, V4_8_WARRIOR_OLD_ENGINE],
        [V4_9, V4_9_WARRIOR_OLD_ENGINE],
    ] as const) {
        it(`imports from ${build} with no rows of the player's, the old engine still on`, () => {
            const world = importAndReload(openCharacter(WARRIOR), makeString(data));
            expect(readRows(world).isConverted).toBe(true);
            expect(readRows(world).own).toEqual([]);
            expect(readRows(world).changed).toEqual({});
            expect(world.getSavedSettings()!.shouldUseProcRules).toBe(false);
        });
    }
});

describe("an old string's rows", () => {
    it("are made the same when it is imported as a profile of its own and used", () => {
        const opened = openCharacter(WARLOCK);
        importAsNew(opened, makeString(V4_8_WARLOCK_PROC_RULES));
        answer(opened, "Use");
        const world = reloadWorld(opened);
        world.advance(1);
        expect(findOwnRow(world, SHADOWBURN, "finish")).toBeDefined();
        expect(readRows(world).changed[SHADOW_BOLT_CDM_ROW]).toBeDefined();
    });

    it("keep what was changed in another class's built-in rows: a profile serves characters of any class", () => {
        const world = importAndReload(openCharacter(PRIEST), makeString(V4_8_WARLOCK_PROC_RULES));
        expect(readRows(world).changed[SHADOW_BOLT_CDM_ROW]).toEqual([
            { conditions: [{ type: "buff", value: SHADOW_TRANCE }], isOff: true },
        ]);
    });

    it("come out the same exported again and imported by another character", () => {
        const first = importAndReload(openCharacter(WARLOCK), makeString(V4_8_WARLOCK_PROC_RULES));
        const rows = readRows(first);
        expect(rows.isConverted).toBe(true);
        openProfilesWindow(first);
        const text = exportString(first);
        const second = createWorld((state) => {
            playAs(state, WARLOCK);
            learnSpell(state, { id: SHADOWBURN, name: "Shadowburn", rank: 1, icon: 136191, isHarmful: true });
        });
        second.advance(1);
        openProfilesWindow(second);
        expect(readRows(importAndReload(second, text))).toEqual(rows);
    });
});

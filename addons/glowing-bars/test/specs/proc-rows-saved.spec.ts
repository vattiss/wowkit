// The proc rows as saved (the reworked proc rules): what a character keeps of them, and what is left of a damaged or
// hand-edited save. A row needs a spell; its ID stays its own; a rule set needs a condition the addon knows. A built-in
// row the player changed by the old rules keeps the change, its spell's switch too, and what the row asks more today.
import { createWorld, describe, expect, it, playAs, MAGE, PALADIN, WARRIOR } from "@wowkit/test-kit";

const FIRE_BLAST = 2136;
const UNSEALED_WRATH = 1311703;
const EXECUTE = 5308;
const DEFENSIVE_STANCE = 71;
const HEATING_UP = 48107;
const HEATING_UP_NAME = "Heating Up";
const SHADOW_BOLT_ROW = "WARLOCK.shadowBolt";

/**
 * The rows a mage keeps after a login with these saved (a table of them as a build of the rows saves it: made from the old
 * rules already), and these other settings.
 */
function loadRows(procRows: unknown, saved: Record<string, unknown> = {}): Record<string, unknown> {
    const kept = type(procRows) === "table" ? { isConverted: true, ...(procRows as object) } : procRows;
    const world = createWorld((state) => playAs(state, MAGE), { procRows: kept, ...saved });
    world.advance(1);
    return (world.getSavedSettings() as { procRows: Record<string, unknown> }).procRows;
}

describe("the proc rows as saved", () => {
    it("start empty for a new character", () => {
        const world = createWorld((state) => playAs(state, MAGE));
        world.advance(1);
        const rows = (world.getSavedSettings() as { procRows: Record<string, unknown> }).procRows;
        expect(rows.own).toEqual([]);
        expect(rows.changed).toEqual({});
        expect(rows.deleted).toEqual({});
    });

    it("keep a row of the player's as it was: its ID, spell, name and rule sets with NOT", () => {
        const row = {
            id: "own.1",
            spellId: FIRE_BLAST,
            name: HEATING_UP_NAME,
            ruleSets: [
                { conditions: [{ type: "inRange" }, { type: "buffStacks", value: HEATING_UP, stacks: 3, isNot: true }] },
                { conditions: [{ type: "instant" }], isOff: true, isLogged: true },
            ],
        };
        expect(loadRows({ own: [row] }).own).toEqual([row]);
    });

    it("drop a row with no spell, and give a missing or repeated ID the next free one", () => {
        const rule = { conditions: [{ type: "usable" }] };
        const own = loadRows({
            own: [
                { id: "own.1", spellId: FIRE_BLAST, ruleSets: [rule] },
                { id: "own.1", spellId: FIRE_BLAST, ruleSets: [rule] },
                { spellId: FIRE_BLAST, ruleSets: [rule] },
                { id: "own.9", ruleSets: [rule] },
                "not a row",
            ],
        }).own as { id: string }[];
        expect(own.map((row) => row.id)).toEqual(["own.1", "own.2", "own.3"]);
    });

    it("trim a name, and keep none for an empty one", () => {
        const own = loadRows({
            own: [
                { id: "own.1", spellId: FIRE_BLAST, name: "  Heating Up ", ruleSets: [] },
                { id: "own.2", spellId: FIRE_BLAST, name: "   ", ruleSets: [] },
            ],
        }).own as { name?: string }[];
        expect(own.map((row) => row.name ?? "-")).toEqual([HEATING_UP_NAME, "-"]);
    });

    it("drop a condition it does not know and a rule set left with none; stacks only on a buff's stacks", () => {
        const own = loadRows({
            own: [
                {
                    id: "own.1",
                    spellId: FIRE_BLAST,
                    ruleSets: [
                        { conditions: [{ type: "isGlowing" }] },
                        { conditions: [{ type: "usable", stacks: 3, isNot: "yes" }, { type: "never" }] },
                        { conditions: "none" },
                    ],
                },
            ],
        }).own as { ruleSets: unknown[] }[];
        expect(own[0]!.ruleSets).toEqual([{ conditions: [{ type: "usable" }] }]);
    });

    it("keep the built-in rows changed and deleted, by their ID", () => {
        const rows = loadRows({
            changed: { [SHADOW_BOLT_ROW]: [{ conditions: [{ type: "instant" }] }, { conditions: [] }] },
            deleted: { "MAGE.arcaneMissiles": true, "WARRIOR.revenge": false },
        });
        expect(rows.changed).toEqual({ [SHADOW_BOLT_ROW]: [{ conditions: [{ type: "instant" }] }] });
        expect(rows.deleted).toEqual({ "MAGE.arcaneMissiles": true });
    });

    it("start again from nothing where the save is not a table", () => {
        expect(loadRows("broken", { shouldUseProcRules: false }).own).toEqual([]);
    });
});

describe("what the proc rows keep beside them", () => {
    it("keep the new rows' states, the spells to check and the note read, as far as they make sense", () => {
        const rows = loadRows({
            own: [],
            newRows: { "MAGE.evocation": "done", "MAGE.fireBlast": "done", "WARLOCK.later": "offered", "MAGE.later": "maybe" },
            checkSpells: [FIRE_BLAST, "not a spell"],
            isNoteDone: "yes",
        });
        const kept = (rows.newRows ?? {}) as Record<string, string | undefined>;
        expect([kept["MAGE.evocation"], kept["MAGE.fireBlast"], kept["WARLOCK.later"], kept["MAGE.later"]]).toEqual([
            "done",
            "done",
            "offered",
            undefined,
        ]);
        expect(rows.checkSpells).toEqual([FIRE_BLAST]);
        expect(rows.isNoteDone).toBeUndefined();
    });
});

describe("the proc rows made from the old rules", () => {
    const OLD_RULE = { spellId: FIRE_BLAST, kind: "inRange", result: "glow", priority: 1 };

    it("are made once and saved, whether the proc rules are on or not", () => {
        for (const isOn of [true, false]) {
            const rows = loadRows(undefined, { procRules: [OLD_RULE], shouldUseProcRules: isOn });
            expect(rows.isConverted).toBe(true);
            expect(rows.own).toEqual([{ id: "own.1", spellId: FIRE_BLAST, ruleSets: [{ conditions: [{ type: "inRange" }] }] }]);
        }
    });

    it("are not made again once saved: the old rules stay for older builds", () => {
        const rows = loadRows({ own: [] }, { procRules: [OLD_RULE] });
        expect(rows.own).toEqual([]);
    });
});

describe("the built-in rows made from the old rules the player changed", () => {
    /** The built-in rows a character of this class changed, once its old settings were converted. */
    function loadChanged(classInfo: typeof PALADIN, saved: Record<string, unknown>): Record<string, unknown> {
        const world = createWorld((state) => playAs(state, classInfo), saved);
        world.advance(1);
        return (world.getSavedSettings() as { procRows: { changed: Record<string, unknown> } }).procRows.changed;
    }

    it("keep a row switched off by its spell's switch: Unsealed Wrath's stacks, off on the Procs tab", () => {
        const changed = loadChanged(PALADIN, { enabledSpells: { [`${UNSEALED_WRATH}`]: false } });
        const conditions = [{ type: "buffStacks", value: UNSEALED_WRATH, stacks: 3 }];
        expect(changed["PALADIN.unsealedWrath"]).toEqual([{ conditions, isOff: true }]);
    });

    it("keep what the built-in row asks more than the old rule did: Execute switched off, in Defensive Stance", () => {
        const changed = loadChanged(WARRIOR, { disabledProcRules: { [`${EXECUTE}:targetHealth:20`]: true } });
        const conditions = [
            { type: "targetHealth", value: 20 },
            { type: "myStance", value: DEFENSIVE_STANCE },
        ];
        expect(changed["WARRIOR.executeDefensive"]).toEqual([{ conditions, isOff: true }]);
    });
});

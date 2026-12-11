// A proc's row on the Procs tab, with the proc rules on: where only the game's gates light its rows in a fight (health, mana,
// stacks), its glow can't sound or keep a glow time, so Sound is faded. Its own row of no name goes by its rows of no name, as
// a named row's ("Holy Light (low)") goes by that row.
import { createWorld, describe, expect, it, learnSpell, PALADIN, playAs, type SpellDefinition, type World } from "@wowkit/test-kit";
import { findRow, showTab, toggleTable } from "./table.helpers";

const HOLY_LIGHT: SpellDefinition = { id: 635, name: "Holy Light", rank: 1, icon: 135920, isHelpful: true };
const RANK_2: SpellDefinition = { ...HOLY_LIGHT, id: 639, rank: 2 };
const LOW_HEALTH = { conditions: [{ type: "myHealth", value: 35 }] };
const LOWER_HEALTH = { conditions: [{ type: "myHealth", value: 20 }] };
const USABLE = { conditions: [{ type: "usable" }] };
const FADED_ALPHA = 0.4;

/** A paladin with Holy Light on button 1, lit by these rows of the player's, and the table open on its Procs tab. */
function openProcs(ownRows: unknown[]): World {
    const world = createWorld(
        (state) => {
            playAs(state, PALADIN);
            learnSpell(state, HOLY_LIGHT);
            state.spells[RANK_2.id] = RANK_2;
            state.bars[1] = HOLY_LIGHT.id;
        },
        { shouldUseProcRules: true, procRows: { own: ownRows, changed: {}, deleted: {}, isConverted: true } },
    );
    world.advance(1);
    toggleTable();
    showTab(world, "Procs");
    return world;
}

describe("Sound of a proc's row lit by the game alone in a fight", () => {
    it("is faded on its own row when all its rows of no name have a gate in every rule set", () => {
        const world = openProcs([
            { id: "own.1", spellId: HOLY_LIGHT.id, ruleSets: [LOW_HEALTH, LOWER_HEALTH] },
            { id: "own.2", spellId: HOLY_LIGHT.id, ruleSets: [LOWER_HEALTH] },
        ]);
        expect(findRow(world, HOLY_LIGHT.name).sound.alpha).toBe(FADED_ALPHA);
    });

    it("is not faded on its own row when one rule set of no gate can light it", () => {
        const world = openProcs([
            { id: "own.1", spellId: HOLY_LIGHT.id, ruleSets: [LOW_HEALTH] },
            { id: "own.2", spellId: HOLY_LIGHT.id, ruleSets: [USABLE] },
        ]);
        expect(findRow(world, HOLY_LIGHT.name).sound.alpha).toBe(1);
    });

    it("is not faded when another rank's row of no name can light it", () => {
        const world = openProcs([
            { id: "own.1", spellId: HOLY_LIGHT.id, ruleSets: [LOW_HEALTH] },
            { id: "own.2", spellId: RANK_2.id, ruleSets: [USABLE] },
        ]);
        expect(findRow(world, HOLY_LIGHT.name).sound.alpha).toBe(1);
    });

    it("is faded when the only rule set of no gate is switched off", () => {
        const world = openProcs([{ id: "own.1", spellId: HOLY_LIGHT.id, ruleSets: [LOW_HEALTH, { ...USABLE, isOff: true }] }]);
        expect(findRow(world, HOLY_LIGHT.name).sound.alpha).toBe(FADED_ALPHA);
    });

    it("is not faded on a named row when another rank's row of that name can light it", () => {
        const world = openProcs([
            { id: "own.1", spellId: HOLY_LIGHT.id, name: "low", ruleSets: [LOW_HEALTH] },
            { id: "own.2", spellId: RANK_2.id, name: "low", ruleSets: [USABLE] },
        ]);
        expect(findRow(world, "Holy Light (low)").sound.alpha).toBe(1);
    });

    it("goes by the row of its name on a named row, not by the rows of no name", () => {
        const world = openProcs([
            { id: "own.1", spellId: HOLY_LIGHT.id, ruleSets: [USABLE] },
            { id: "own.2", spellId: HOLY_LIGHT.id, name: "low", ruleSets: [LOW_HEALTH] },
        ]);
        expect(findRow(world, HOLY_LIGHT.name).sound.alpha).toBe(1);
        expect(findRow(world, "Holy Light (low)").sound.alpha).toBe(FADED_ALPHA);
    });
});

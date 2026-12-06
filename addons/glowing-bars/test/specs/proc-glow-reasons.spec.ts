// Why a proc glows with the proc rules on: its spell's tooltip names the row and the rule set that lights it (a built-in row
// says so; one only the game lights in a fight "may glow" there), and the Log writes to the chat, once a fight, what the
// game decides for a rule set with Log on.
import { createWorld, describe, expect, it, learnSpell, PALADIN, playAs, type SpellDefinition, type World } from "@wowkit/test-kit";
import { HAMMER } from "./proc-row-window.helpers";

const HOLY_LIGHT: SpellDefinition = { id: 635, name: "Holy Light", rank: 1, icon: 135920, isHelpful: true };
const LOW_HEALTH = { conditions: [{ type: "myHealth", value: 35 }] };

/** A paladin with Holy Light and Hammer of Wrath on bars 1 and 2, Holy Light lit by these rows of the player's. */
function createPaladin(ownRows: unknown[], isOn = true): World {
    const world = createWorld(
        (state) => {
            playAs(state, PALADIN);
            learnSpell(state, HOLY_LIGHT);
            learnSpell(state, HAMMER);
            state.bars[1] = HOLY_LIGHT.id;
            state.bars[2] = HAMMER.id;
            state.health = 20;
        },
        { shouldUseProcRules: isOn, procRows: { own: ownRows, changed: {}, deleted: {}, isConverted: true } },
    );
    world.advance(1);
    return world;
}

describe("the tooltip of a proc lit by the proc rules", () => {
    it("names the row and the rule set that light it, a built-in row and one the game may light saying so", () => {
        const world = createPaladin([
            {
                id: "own.1",
                spellId: HOLY_LIGHT.id,
                ruleSets: [{ conditions: [{ type: "afterDodge" }] }, { conditions: [{ type: "usable" }] }],
            },
            { id: "own.2", spellId: HOLY_LIGHT.id, name: "low", ruleSets: [LOW_HEALTH] },
        ]);
        expect(world.tooltipLines("spell", HOLY_LIGHT.id)).toEqual([
            "Glowing because: Holy Light: Usable\nMay glow in combat: Holy Light (low): My health below 35%",
        ]);
        expect(world.tooltipLines("spell", HAMMER.id)).toEqual(["Glowing because: Hammer of Wrath (built-in): Usable"]);
    });

    it("says nothing of a spell that is dark, nor with the rules off", () => {
        const rows = [{ id: "own.1", spellId: HOLY_LIGHT.id, ruleSets: [{ conditions: [{ type: "usable", isNot: true }] }] }];
        expect(createPaladin(rows).tooltipLines("spell", HOLY_LIGHT.id)).toEqual([]);
        expect(createPaladin(rows, false).tooltipLines("spell", HAMMER.id)).toEqual([]);
    });

    it("says nothing while the spell is on its cooldown, its glow down", () => {
        const world = createPaladin([{ id: "own.1", spellId: HOLY_LIGHT.id, ruleSets: [{ conditions: [{ type: "usable" }] }] }]);
        expect(world.tooltipLines("spell", HOLY_LIGHT.id)).toEqual(["Glowing because: Holy Light: Usable"]);
        world.state.cooldowns[HOLY_LIGHT.id] = { start: GetTime(), duration: 30 };
        world.advance(1);
        expect(world.glowAlphasOn(1)).toEqual([]);
        expect(world.tooltipLines("spell", HOLY_LIGHT.id)).toEqual([]);
    });
});

describe("the Log of a rule set", () => {
    const LINE = "Holy Light (low): My health below 35% is decided by the game in combat";

    function countLines(world: World): number {
        return world.chat.filter((line) => line.includes(LINE)).length;
    }

    it("writes once a fight what the game decides for it", () => {
        const world = createPaladin([{ id: "own.1", spellId: HOLY_LIGHT.id, name: "low", ruleSets: [{ ...LOW_HEALTH, isLogged: true }] }]);
        expect(countLines(world)).toBe(0);
        world.state.isInCombat = true;
        world.advance(5);
        expect(countLines(world)).toBe(1);
        world.state.isInCombat = false;
        world.advance(2);
        world.state.isInCombat = true;
        world.advance(2);
        expect(countLines(world)).toBe(2);
    });

    it("writes nothing for a rule set with Log off", () => {
        const world = createPaladin([{ id: "own.1", spellId: HOLY_LIGHT.id, name: "low", ruleSets: [LOW_HEALTH] }]);
        world.state.isInCombat = true;
        world.advance(5);
        expect(countLines(world)).toBe(0);
    });
});

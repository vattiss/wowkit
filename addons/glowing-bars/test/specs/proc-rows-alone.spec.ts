// The proc rows stand alone: a rule set only the game can light in a fight (here on the player's health) glows beside
// another row of the spell that the addon lit, but adds nothing to its own row while that row is lit.
import { createWorld, describe, expect, it, learnSpell, PALADIN, playAs, type SpellDefinition, type World } from "@wowkit/test-kit";

const HOLY_LIGHT: SpellDefinition = { id: 635, name: "Holy Light", rank: 1, icon: 135920, isHelpful: true };
const USABLE = { spellId: HOLY_LIGHT.id, kind: "usable", result: "glow", priority: 1 };
const LOW_HEALTH = { spellId: HOLY_LIGHT.id, kind: "myHealth", value: 35, result: "glow", priority: 1 };

/** A paladin at 20% health with Holy Light on button 1, and these rules. */
function createPaladin(procRules: unknown[]): World {
    const world = createWorld(
        (state) => {
            playAs(state, PALADIN);
            learnSpell(state, HOLY_LIGHT);
            state.bars[1] = HOLY_LIGHT.id;
            state.health = 20;
        },
        { shouldUseProcRules: true, procRules },
    );
    world.advance(1);
    return world;
}

describe("a proc row's rule set on the health", () => {
    it("glows beside another row of the spell that is lit", () => {
        expect(createPaladin([USABLE, LOW_HEALTH]).glowsOn(1)).toBe(2);
    });

    it("adds nothing to its own row while that row is lit, and glows once it is not", () => {
        const world = createPaladin([
            { ...USABLE, group: "low" },
            { ...LOW_HEALTH, group: "low" },
        ]);
        expect(world.glowsOn(1)).toBe(1);
        world.state.unusableSpells[HOLY_LIGHT.id] = true;
        world.advance(1);
        expect(world.glowsOn(1)).toBe(1);
        expect(world.glowAlphasOn(1)).toEqual([1]);
    });
});

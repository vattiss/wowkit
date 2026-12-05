// The proc rules on the player's stance or form (beta): "glow Hamstring in Defensive Stance". The stance bar stays
// readable in a fight (checked in the game), so the condition is a readable one: it holds in that stance only, and a NOT
// in front of it (a No glow rule) keeps the spell dark there.
import { createWorld, describe, expect, it, learnSpell, playAs, WARRIOR, type SpellDefinition, type World } from "@wowkit/test-kit";

const HAMSTRING: SpellDefinition = { id: 1715, name: "Hamstring", rank: 1, icon: 132316, isHarmful: true };
const BATTLE_STANCE = 2457;
const DEFENSIVE_STANCE = 71;
const IN_DEFENSIVE = { spellId: HAMSTRING.id, kind: "myStance", value: DEFENSIVE_STANCE, result: "glow", priority: 1 };

/** A warrior in this stance with Hamstring on button 1, and these rules. */
function createWarrior(stance: number | undefined, procRules: unknown[]): World {
    const world = createWorld(
        (state) => {
            playAs(state, WARRIOR);
            learnSpell(state, HAMSTRING);
            state.bars[1] = HAMSTRING.id;
            state.stances = [BATTLE_STANCE, DEFENSIVE_STANCE];
            state.activeStance = stance;
        },
        { shouldUseProcRules: true, procRules },
    );
    world.advance(1);
    return world;
}

describe("a proc rule on the stance", () => {
    it("lights the spell in that stance only, in a fight too", () => {
        const world = createWarrior(DEFENSIVE_STANCE, [IN_DEFENSIVE]);
        expect(world.glowsOn(1)).toBe(1);
        world.state.isInCombat = true;
        world.fire("PLAYER_REGEN_DISABLED");
        world.advance(1);
        expect(world.glowsOn(1)).toBe(1);
        world.state.activeStance = BATTLE_STANCE;
        world.fire("UPDATE_SHAPESHIFT_FORM");
        world.advance(1);
        expect(world.glowsOn(1)).toBe(0);
    });

    it("holds in no stance with none active", () => {
        expect(createWarrior(undefined, [IN_DEFENSIVE]).glowsOn(1)).toBe(0);
    });

    it("keeps the spell dark in that stance as a No glow rule", () => {
        const usable = { spellId: HAMSTRING.id, kind: "usable", result: "glow", priority: 2 };
        const notDefensive = { ...IN_DEFENSIVE, result: "noGlow" };
        expect(createWarrior(DEFENSIVE_STANCE, [usable, notDefensive]).glowsOn(1)).toBe(0);
        expect(createWarrior(BATTLE_STANCE, [usable, notDefensive]).glowsOn(1)).toBe(1);
    });
});

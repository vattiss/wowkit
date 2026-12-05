// A proc the player added by its ID on the Procs tab, with the proc rules on: a row of theirs lit while the game calls the
// spell usable, as it glowed before the rules; a rule of the player's on the spell decides instead.
import { createWorld, describe, expect, it, learnSpell, playAs, WARRIOR, type SpellDefinition, type World } from "@wowkit/test-kit";

const RECKLESSNESS: SpellDefinition = { id: 1719, name: "Recklessness", rank: 1, icon: 132109, isHelpful: true };
const ADDED = [{ id: RECKLESSNESS.id, reminderType: "proc" }];

/** A warrior with Recklessness added as a proc, on button 1. */
function createWarrior(saved: Record<string, unknown> = {}): World {
    const world = createWorld(
        (state) => {
            playAs(state, WARRIOR);
            learnSpell(state, RECKLESSNESS);
            state.bars[1] = RECKLESSNESS.id;
        },
        { shouldUseProcRules: true, addedSpells: ADDED, ...saved },
    );
    world.advance(1);
    return world;
}

describe("a proc added by its ID, with the proc rules on", () => {
    it("glows while the game calls it usable, and not while it doesn't", () => {
        const world = createWarrior();
        expect(world.glowsOn(1)).toBe(1);
        world.state.unusableSpells[RECKLESSNESS.id] = true;
        world.advance(1);
        expect(world.glowsOn(1)).toBe(0);
    });

    it("goes by the player's rule on it instead, usable or not", () => {
        const rule = { spellId: RECKLESSNESS.id, kind: "myRole", value: 1, result: "glow", priority: 1 };
        const world = createWarrior({ procRules: [rule] });
        expect(world.glowsOn(1)).toBe(0);
    });
});

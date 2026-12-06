// Two rows of one spell whose rule sets the addon can read, lit at once (the proc rules, beta): each draws its own glow in
// its own look, with its own sound and message; nothing ranks them. A row switched off lights nothing.
import { createWorld, describe, expect, it, learnSpell, PALADIN, playAs, type World } from "@wowkit/test-kit";

const HOLY_STRIKE = { id: 407676, name: "Holy Strike", rank: 1, icon: 135891, isHarmful: true };
const USABLE = { conditions: [{ type: "usable" }] };
const RAID_WARNING = 8959;
const READY_CHECK = 8960;

/** A paladin with Holy Strike on button 1, lit by a row of no name and one named "mine", each in a look of its own. */
function createPaladin(saved: Record<string, unknown> = {}): World {
    const world = createWorld(
        (state) => {
            playAs(state, PALADIN);
            learnSpell(state, HOLY_STRIKE);
            state.bars[1] = HOLY_STRIKE.id;
        },
        {
            shouldUseProcRules: true,
            procRows: {
                own: [
                    { id: "own.1", spellId: HOLY_STRIKE.id, ruleSets: [USABLE] },
                    { id: "own.2", spellId: HOLY_STRIKE.id, name: "mine", ruleSets: [USABLE] },
                ],
                changed: {},
                deleted: {},
                isConverted: true,
            },
            spellStyles: {
                "proc:Holy Strike": { color: [1, 0, 0], sound: "raidwarning", isMessageOn: true },
                "proc:Holy Strike (mine)": { color: [0, 0, 1], sound: "readycheck", isMessageOn: true },
            },
            ...saved,
        },
    );
    world.advance(1);
    return world;
}

describe("two rows of a spell lit at once", () => {
    it("draw two glows, each in its row's look, with each row's sound and message", () => {
        const world = createPaladin();
        expect(world.glowsOn(1)).toBe(2);
        expect(world.sounds.includes(RAID_WARNING)).toBe(true);
        expect(world.sounds.includes(READY_CHECK)).toBe(true);
        expect(world.notice().split("\n").length).toBe(2);
    });

    it("draw one glow while one of them is switched off", () => {
        const world = createPaladin({ enabledSpells: { "group:Holy Strike:mine": false } });
        expect(world.glowsOn(1)).toBe(1);
        expect(world.sounds.includes(RAID_WARNING)).toBe(true);
        expect(world.sounds.includes(READY_CHECK)).toBe(false);
        expect(world.notice().split("\n").length).toBe(1);
    });
});

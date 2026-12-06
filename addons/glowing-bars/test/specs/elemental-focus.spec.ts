import { createWorld, describe, expect, it, learnSpell, playAs, SHAMAN, type SpellDefinition, type World } from "@wowkit/test-kit";

const LIGHTNING_BOLT: SpellDefinition = { id: 403, name: "Lightning Bolt", rank: 1, icon: 136048, maxRange: 30, isHarmful: true };
const CLEARCASTING = 16246;

interface ShamanSetup {
    castTimeMs?: number;
    cost?: number;
    hasClearcasting?: boolean;
    saved?: Record<string, unknown>;
}

/**
 * A shaman with Lightning Bolt on button 1, a cast of 1.5 s costing 100 mana; after the login its proc comes, as told: its
 * cast time, its cost, Clearcasting's buff.
 */
function createShaman(setup: ShamanSetup): World {
    const world = createWorld((state) => {
        playAs(state, SHAMAN);
        learnSpell(state, { ...LIGHTNING_BOLT, castTimeMs: 1500 });
        state.bars[1] = LIGHTNING_BOLT.id;
        state.spellCosts[LIGHTNING_BOLT.id] = 100;
        state.spells[CLEARCASTING] = { id: CLEARCASTING, name: "Clearcasting", rank: 1, icon: 1, isHelpful: true };
    }, setup.saved);
    world.advance(1);
    world.state.spells[LIGHTNING_BOLT.id]!.castTimeMs = setup.castTimeMs ?? 1500;
    world.state.spellCosts[LIGHTNING_BOLT.id] = setup.cost ?? 100;
    if (setup.hasClearcasting === true) world.state.auras.push(world.makeAura("Clearcasting", CLEARCASTING, 15));
    world.fire("UNIT_AURA", "player");
    world.advance(1);
    return world;
}

describe("Lightning Bolt by Elemental Focus's Clearcasting", () => {
    it("glows by its buff with the built-in procs", () => {
        expect(createShaman({ hasClearcasting: true }).glowsOn(1)).toBe(1);
        expect(createShaman({}).glowsOn(1)).toBe(0);
    });

    describe("by the proc rules", () => {
        const LOOKS = {
            shouldUseProcRules: true,
            spellStyles: {
                "proc:Lightning Bolt (Clearcasting)": { glowPercent: 40 },
                "proc:Lightning Bolt (Clearcasting backup)": { glowPercent: 60 },
            },
        };

        it("glows by its buff, in the look of its row", () => {
            expect(createShaman({ hasClearcasting: true, saved: LOOKS }).glowAlphasOn(1)).toEqual([0.4]);
        });

        it("glows by its being free where no buff tells, in the backup's look", () => {
            expect(createShaman({ cost: 0, saved: LOOKS }).glowAlphasOn(1)).toEqual([0.6]);
            expect(createShaman({ saved: LOOKS }).glowsOn(1)).toBe(0);
        });

        it("glows by its buff and its being free at once, each row in its own look", () => {
            expect(createShaman({ cost: 0, hasClearcasting: true, saved: LOOKS }).glowAlphasOn(1)).toEqual([0.4, 0.6]);
        });

        it("still glows when Maelstrom Weapon makes it instant, in its own look", () => {
            expect(createShaman({ castTimeMs: 0, saved: LOOKS }).glowAlphasOn(1)).toEqual([1]);
        });
    });
});

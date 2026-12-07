import { createWorld, describe, expect, it, learnSpell, playAs, SHAMAN, type SpellDefinition, type World } from "@wowkit/test-kit";
import { findRow, showTab, toggleTable } from "./table.helpers";

const LIGHTNING_BOLT: SpellDefinition = { id: 403, name: "Lightning Bolt", rank: 1, icon: 136048, maxRange: 30, isHarmful: true };
const CLEARCASTING = 16246;
/** The points in Elemental, Enhancement and Restoration of a shaman of each main tree. */
const ELEMENTAL = [31, 5, 0];
const ENHANCEMENT = [5, 31, 0];

interface ShamanSetup {
    castTimeMs?: number;
    cost?: number;
    hasClearcasting?: boolean;
    saved?: Record<string, unknown>;
    talentPoints?: number[];
}

/**
 * A shaman with Lightning Bolt on button 1, a cast of 1.5 s costing 100 mana; after the login its proc comes, as told: its
 * cast time, its cost, Clearcasting's buff.
 */
function createShaman(setup: ShamanSetup): World {
    const world = createWorld((state) => {
        playAs(state, SHAMAN);
        if (setup.talentPoints !== undefined) state.talentPoints = setup.talentPoints;
        learnSpell(state, { ...LIGHTNING_BOLT, castTimeMs: 1500 });
        state.bars[1] = LIGHTNING_BOLT.id;
        state.spellCosts[LIGHTNING_BOLT.id] = 100;
        state.spells[CLEARCASTING] = { id: CLEARCASTING, name: "Clearcasting", rank: 1, icon: 1, isHelpful: true };
        state.talentTreeNames = ["Elemental", "Enhancement", "Restoration"];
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
    it("glows by its buff for an elemental shaman with the built-in procs", () => {
        expect(createShaman({ hasClearcasting: true, talentPoints: ELEMENTAL }).glowsOn(1)).toBe(1);
        expect(createShaman({ talentPoints: ELEMENTAL }).glowsOn(1)).toBe(0);
    });

    it("does not glow by its buff for an enhancement shaman, who glows only when Maelstrom Weapon makes it instant", () => {
        expect(createShaman({ hasClearcasting: true, talentPoints: ENHANCEMENT }).glowsOn(1)).toBe(0);
        expect(createShaman({ castTimeMs: 0, hasClearcasting: true, talentPoints: ENHANCEMENT }).glowsOn(1)).toBe(1);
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
            expect(createShaman({ hasClearcasting: true, talentPoints: ELEMENTAL, saved: LOOKS }).glowAlphasOn(1)).toEqual([0.4]);
        });

        it("glows by its being free where no buff tells, in the backup's look", () => {
            expect(createShaman({ cost: 0, talentPoints: ELEMENTAL, saved: LOOKS }).glowAlphasOn(1)).toEqual([0.6]);
            expect(createShaman({ talentPoints: ELEMENTAL, saved: LOOKS }).glowsOn(1)).toBe(0);
        });

        it("glows by its buff and its being free at once, each row in its own look", () => {
            expect(createShaman({ cost: 0, hasClearcasting: true, talentPoints: ELEMENTAL, saved: LOOKS }).glowAlphasOn(1)).toEqual([
                0.4, 0.6,
            ]);
        });

        it("still glows when Maelstrom Weapon makes it instant, in its own look", () => {
            expect(createShaman({ castTimeMs: 0, saved: LOOKS }).glowAlphasOn(1)).toEqual([1]);
        });

        it("glows neither by its buff nor by its being free for an enhancement shaman, by its rows' Talent, only by Maelstrom Weapon", () => {
            expect(createShaman({ hasClearcasting: true, talentPoints: ENHANCEMENT, saved: LOOKS }).glowsOn(1)).toBe(0);
            expect(createShaman({ cost: 0, talentPoints: ENHANCEMENT, saved: LOOKS }).glowsOn(1)).toBe(0);
            const maelstrom = { castTimeMs: 0, hasClearcasting: true, talentPoints: ENHANCEMENT, saved: LOOKS };
            expect(createShaman(maelstrom).glowAlphasOn(1)).toEqual([1]);
        });

        it("glows by its buff for an enhancement shaman who set the row's Talent to Any", () => {
            const anyTree = { shouldUseProcRules: true, spellStyles: { "proc:Lightning Bolt (Clearcasting)": { talentTree: 0 } } };
            expect(createShaman({ hasClearcasting: true, talentPoints: ENHANCEMENT, saved: anyTree }).glowsOn(1)).toBe(1);
        });

        it("shows Elemental in the Talent of the rows of Clearcasting, and Any in Lightning Bolt's own", () => {
            const world = createShaman({ talentPoints: ENHANCEMENT, saved: { shouldUseProcRules: true, isTableAdvanced: true } });
            toggleTable();
            showTab(world, "Procs");
            const talentOf = (label: string) => {
                const row = findRow(world, label).swatch.parent;
                const shown = world.frames.filter((frame) => frame.parent === row && frame.isShown && frame.text !== undefined);
                return shown.map((frame) => frame.text).find((words) => words === "Any" || string.find(words!, "^Elem")[0] !== undefined);
            };
            expect(string.find(talentOf("Lightning Bolt (Clearcasting)") ?? "", "^Elem")[0]).toBe(1);
            expect(string.find(talentOf("Lightning Bolt (Clearcasting backup)") ?? "", "^Elem")[0]).toBe(1);
            expect(talentOf("Lightning Bolt")).toBe("Any");
        });
    });
});

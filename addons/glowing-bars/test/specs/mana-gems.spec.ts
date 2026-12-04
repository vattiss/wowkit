// A mage's mana gems (issue #89): each conjure spell glows while its gem is not in the bags, as a reagent running low,
// though its tooltip names no reagent. One of each can be carried, so the limit is 1; the row of the table sets it as any other.
import { createWorld, describe, expect, it, learnSpell, MAGE, playAs, type FakeFrame, type World } from "@wowkit/test-kit";
import { findLabelOnTab, showTab, toggleTable } from "./table.helpers";

const CONJURE_AGATE = { id: 759, name: "Conjure Mana Agate", rank: 1, icon: 134104 };
const CONJURE_RUBY = { id: 10054, name: "Conjure Mana Ruby", rank: 1, icon: 134134 };
const AGATE = 5514;
const RUBY = 8008;

/** A mage with Conjure Mana Ruby on button 1 and Conjure Mana Agate on button 2, these gems in the bags, and these settings. */
function login(gems: { [itemId: number]: number }, saved: Record<string, unknown> = {}): World {
    const world = createWorld((state) => {
        playAs(state, MAGE);
        learnSpell(state, CONJURE_RUBY);
        learnSpell(state, CONJURE_AGATE);
        for (const [itemId, count] of Object.entries(gems)) state.bags[Number(itemId)] = count;
        state.bars[1] = CONJURE_RUBY.id;
        state.bars[2] = CONJURE_AGATE.id;
    }, saved);
    world.advance(2);
    return world;
}

/** The box of the Below column on the row of Conjure Mana Ruby, on the Consumables tab of the open table. */
function findLimitBox(world: World): FakeFrame {
    toggleTable();
    showTab(world, "Consumables");
    const row = findLabelOnTab(world, "Mana Ruby (Conjure Mana Ruby)")!.parent;
    return world.frames.filter((frame) => frame.parent === row && frame.frameType === "EditBox")[2]!;
}

describe("a mage's mana gems", () => {
    it("light the conjure spell of each gem not in the bags", () => {
        const world = login({ [RUBY]: 1 });
        expect(world.glowsOn(1)).toBe(0);
        expect(world.glowsOn(2)).toBe(1);
        expect(login({ [RUBY]: 0, [AGATE]: 1 }).glowsOn(1)).toBe(1);
    });

    it("light the conjure spell whatever its tooltip names: another language may word the gem otherwise", () => {
        const world = createWorld((state) => {
            playAs(state, MAGE);
            learnSpell(state, { ...CONJURE_RUBY, name: "Rubis de mana invoqué" });
            state.bars[1] = CONJURE_RUBY.id;
        });
        world.advance(2);
        expect(world.glowsOn(1)).toBe(1);
    });

    it("are not lit while the low reagents are switched off", () => {
        expect(login({}, { isLowReagentEnabled: false }).glowsOn(1)).toBe(0);
    });

    it("are not lit with their row switched off", () => {
        expect(login({}, { enabledSpells: { [tostring(CONJURE_RUBY.id)]: false } }).glowsOn(1)).toBe(0);
    });

    it("show 1 on their row of the table, and take the limit the player sets there", () => {
        const world = login({ [RUBY]: 1 });
        const box = findLimitBox(world);
        expect(box.text).toBe("1");
        box.text = "2";
        box.scripts.OnEditFocusLost!(box);
        world.advance(1);
        expect(world.getSavedSettings()?.belowLimits).toEqual({ "lowReagent:spell10054": 2 });
        expect(world.glowsOn(1)).toBe(1);
    });
});

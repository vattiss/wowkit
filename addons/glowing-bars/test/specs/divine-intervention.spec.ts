// Divine Intervention's reagent (issue #108): a paladin's Symbol of Divinity runs low below 5 of it, a limit of its own, as
// one goes with each rarely cast Divine Intervention; the type's limit (10 by default) is for the reagents of the group
// buffs. The row of the table sets it as any other.
import { createWorld, describe, expect, it, learnSpell, PALADIN, playAs, type FakeFrame, type World } from "@wowkit/test-kit";
import { findLabelOnTab, showTab, toggleTable } from "./table.helpers";

const DIVINE_INTERVENTION = { id: 19752, name: "Divine Intervention", rank: 1, icon: 136106 };
const SYMBOL_OF_DIVINITY = 17033;

/** A resting paladin with Divine Intervention on its first button, this many symbols in the bags, and these settings. */
function login(symbols: number, saved: Record<string, unknown> = {}, isReagentAsked = true): World {
    const world = createWorld((state) => {
        playAs(state, PALADIN);
        learnSpell(state, DIVINE_INTERVENTION);
        if (isReagentAsked) state.reagentTexts[DIVINE_INTERVENTION.id] = "Symbol of Divinity";
        state.bags[SYMBOL_OF_DIVINITY] = symbols;
        state.bars[1] = DIVINE_INTERVENTION.id;
        state.isResting = true;
    }, saved);
    world.advance(2);
    return world;
}

/** The box of the Below column on the row of Divine Intervention, on the Consumables tab of the open table. */
function findLimitBox(world: World): FakeFrame {
    toggleTable();
    showTab(world, "Consumables");
    const row = findLabelOnTab(world, "Symbol of Divinity (Divine Intervention)")!.parent;
    return world.frames.filter((frame) => frame.parent === row && frame.frameType === "EditBox")[2]!;
}

describe("Divine Intervention's Symbol of Divinity", () => {
    it("runs low below 5, not below the type's 10", () => {
        expect(login(4).glowsOn(1)).toBe(1);
        expect(login(5).glowsOn(1)).toBe(0);
    });

    it("keeps its 5 when the type's limit changes", () => {
        expect(login(5, { reagentBelow: 20 }).glowsOn(1)).toBe(0);
    });

    it("takes the limit the player set on its row", () => {
        expect(login(7, { belowLimits: { "lowReagent:spell19752": 8 } }).glowsOn(1)).toBe(1);
    });

    it("is not asked for when the spell names no reagent on this client", () => {
        expect(login(0, {}, false).glowsOn(1)).toBe(0);
    });

    it("shows 5 on its row of the table, and keeps nothing of its own at 5", () => {
        const world = login(10);
        const box = findLimitBox(world);
        expect(box.text).toBe("5");
        box.text = "8";
        box.scripts.OnEditFocusLost!(box);
        world.advance(1);
        expect(world.getSavedSettings()?.belowLimits).toEqual({ "lowReagent:spell19752": 8 });
        box.text = "5";
        box.scripts.OnEditFocusLost!(box);
        world.advance(1);
        expect((world.getSavedSettings()?.belowLimits as Record<string, number | undefined>)["lowReagent:spell19752"]).toBe(undefined);
    });
});

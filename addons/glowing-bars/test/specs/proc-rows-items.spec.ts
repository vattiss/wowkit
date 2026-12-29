// A proc row on an item (the proc rules, beta, #110): the Mana Ruby at low mana glows on its button while it is in the bags
// and off its cooldown, by what an item may ask (the mana, the health, a buff, the role, the stance, the tree); a rule set
// asking anything of a spell lights nothing on it.
import { createWorld, describe, expect, it, MAGE, playAs, type ClientState, type World } from "@wowkit/test-kit";

const MANA_RUBY = 8008;
const ARCANE_INTELLECT = 1459;
const LOW_MANA = { conditions: [{ type: "myMana", value: 35 }] };

interface Mage {
    mana?: number;
    count?: number;
    ruleSets?: unknown[];
    setUp?: (state: ClientState) => void;
}

/** A mage with the Mana Ruby on button 1, a row of their own on it. */
function createMage({ mana = 100, count = 1, ruleSets = [LOW_MANA], setUp }: Mage = {}): World {
    const world = createWorld(
        (state) => {
            playAs(state, MAGE);
            state.barItems[1] = MANA_RUBY;
            state.bags[MANA_RUBY] = count;
            state.itemNames[MANA_RUBY] = "Mana Ruby";
            state.mana = { current: mana, max: 1000 };
            setUp?.(state);
        },
        {
            shouldUseProcRules: true,
            procRows: { own: [{ id: "own.1", itemId: MANA_RUBY, ruleSets }], changed: {}, deleted: {}, isConverted: true },
            styles: { proc: { isMessageOn: true, messageTextChoice: "typeAndName" } },
        },
    );
    world.advance(1);
    return world;
}

describe("a proc row on an item", () => {
    it("lights it on its button below the mana it asks for (above, the game fades it out)", () => {
        expect(createMage().glowAlphasOn(1)).toEqual([1]);
        expect(createMage({ mana: 800 }).glowAlphasOn(1)).toEqual([0]);
    });

    it("is saved by its item, its key made from it", () => {
        const own = (createMage().getSavedSettings()!.procRows as { own: { itemId: number; spellId: number }[] }).own;
        expect([own[0]!.itemId, own[0]!.spellId]).toEqual([MANA_RUBY, 1000000000 + MANA_RUBY]);
    });

    it("lights nothing with none in the bags, or while the item is on its cooldown", () => {
        expect(createMage({ count: 0 }).glowAlphasOn(1)).toEqual([]);
        const onCooldown = createMage({ setUp: (state) => (state.itemCooldowns[MANA_RUBY] = { start: 1000, duration: 120 }) });
        expect(onCooldown.glowAlphasOn(1)).toEqual([]);
    });

    it("stays lit through a short lockout of the items: it is still ready", () => {
        const locked = createMage({ setUp: (state) => (state.itemCooldowns[MANA_RUBY] = { start: 1000, duration: 3 }) });
        expect(locked.glowsOn(1)).toBe(1);
    });

    it("lights it by a buff, which the addon reads, and names the item in its message", () => {
        const buff = { conditions: [{ type: "buff", value: ARCANE_INTELLECT }] };
        const world = createMage({
            ruleSets: [buff],
            setUp: (state) => state.auras.push({ name: "Arcane Intellect", spellId: ARCANE_INTELLECT, expirationTime: 3000 }),
        });
        expect(world.glowAlphasOn(1)).toEqual([1]);
        expect(world.notice()).toContain("Mana Ruby");
    });

    it("lights nothing by a rule set that asks something of a spell", () => {
        expect(createMage({ ruleSets: [{ conditions: [{ type: "usable" }] }] }).glowAlphasOn(1)).toEqual([]);
        const both = [{ conditions: [{ type: "inRange" }, { type: "myMana", value: 35 }] }];
        expect(createMage({ ruleSets: both }).glowAlphasOn(1)).toEqual([]);
    });
});

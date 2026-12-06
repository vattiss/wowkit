// The rule sets of the proc rows only the game can light (the health, the mana): one with NOT lights the other side of its
// gate; two or three such conditions in a rule set must all hold; a fourth is more than a glow can take, and lights nothing.
// The message fades by the percent of a rule set with that one gate only.
import {
    createWorld,
    describe,
    expect,
    it,
    learnSpell,
    PALADIN,
    playAs,
    targetEnemy,
    type SpellDefinition,
    type World,
} from "@wowkit/test-kit";

const HOLY_LIGHT: SpellDefinition = { id: 635, name: "Holy Light", rank: 1, icon: 135920, isHelpful: true };
const MY_HEALTH = { type: "myHealth", value: 35 };
const MY_MANA = { type: "myMana", value: 50 };
const TARGET_HEALTH = { type: "targetHealth", value: 20 };

interface Health {
    /** The player's health and mana, in percent. */
    health: number;
    mana: number;
    target: number;
}

/** A paladin with Holy Light on button 1, lit by a row of these conditions (one rule set), at this health and mana. */
function createPaladin(conditions: unknown[], { health, mana, target }: Health, saved: Record<string, unknown> = {}): World {
    const procRows = {
        own: [{ id: "own.1", spellId: HOLY_LIGHT.id, name: "low", ruleSets: [{ conditions }] }],
        changed: {},
        deleted: {},
        isConverted: true,
    };
    const world = createWorld(
        (state) => {
            playAs(state, PALADIN);
            learnSpell(state, HOLY_LIGHT);
            state.bars[1] = HOLY_LIGHT.id;
            state.health = health;
            state.mana = { current: mana * 10, max: 1000 };
            targetEnemy(state, { health: target });
        },
        { shouldUseProcRules: true, procRows, ...saved },
    );
    world.advance(1);
    return world;
}

const LOW = { health: 20, mana: 10, target: 15 };

describe("a proc row's rule set the game lights", () => {
    it("lights the other side of its gate with NOT", () => {
        const notLow = [{ ...MY_HEALTH, isNot: true }];
        expect(createPaladin(notLow, LOW).glowAlphasOn(1)).toEqual([0]);
        expect(createPaladin(notLow, { ...LOW, health: 50 }).glowAlphasOn(1)).toEqual([1]);
    });

    it("opens and shuts at whole percents: 35.5% is still below 36%, and NOT opens there only from 36%", () => {
        expect(createPaladin([MY_HEALTH], { ...LOW, health: 35.5 }).glowAlphasOn(1)).toEqual([1]);
        expect(createPaladin([MY_HEALTH], { ...LOW, health: 36 }).glowAlphasOn(1)).toEqual([0]);
        const notLow = [{ ...MY_HEALTH, isNot: true }];
        expect(createPaladin(notLow, { ...LOW, health: 35.5 }).glowAlphasOn(1)).toEqual([0]);
        expect(createPaladin(notLow, { ...LOW, health: 36 }).glowAlphasOn(1)).toEqual([1]);
    });

    it("lights with two such conditions only while both hold", () => {
        const both = [MY_HEALTH, MY_MANA];
        expect(createPaladin(both, LOW).glowAlphasOn(1)).toEqual([1]);
        expect(createPaladin(both, { ...LOW, mana: 80 }).glowAlphasOn(1)).toEqual([0]);
        expect(createPaladin(both, { ...LOW, health: 50 }).glowAlphasOn(1)).toEqual([0]);
    });

    it("lights with three such conditions only while all hold", () => {
        const all = [MY_HEALTH, MY_MANA, TARGET_HEALTH];
        expect(createPaladin(all, LOW).glowAlphasOn(1)).toEqual([1]);
        expect(createPaladin(all, { ...LOW, target: 50 }).glowAlphasOn(1)).toEqual([0]);
    });

    it("shows its message faded by the percent only where that is all the game decides", () => {
        const messageOn = { spellStyles: { "proc:Holy Light (low)": { isMessageOn: true, messageTextChoice: "name" } } };
        const isMessageShown = (world: World) =>
            world.frames.some((frame) => frame.isShown && frame.fontStrings.some((text) => (text.text ?? "").includes(HOLY_LIGHT.name)));
        expect(isMessageShown(createPaladin([MY_HEALTH], LOW, messageOn))).toBe(true);
        // Low health, but not low mana: no glow, so no message either
        const both = createPaladin([MY_HEALTH, MY_MANA], { ...LOW, mana: 80 }, messageOn);
        expect([both.glowAlphasOn(1), isMessageShown(both)]).toEqual([[0], false]);
    });

    it("lights nothing with a fourth, more than a glow can take", () => {
        const four = [MY_HEALTH, MY_MANA, TARGET_HEALTH, { type: "myHealth", value: 30 }];
        expect(createPaladin(four, LOW).glowsOn(1)).toBe(0);
    });
});

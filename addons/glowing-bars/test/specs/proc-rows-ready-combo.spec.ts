// Two conditions of the proc rows (beta): Spell off cooldown (another spell's cooldown is over, by the addon's tracker:
// the row's own spell glows only while ready anyway) and Combo points (at least N; NOT, fewer), both told in a fight too.
// In the editor, combo points take a compare and a number but are not one of the 3 conditions the game decides; the spell
// is picked from those with a cooldown; an item's row may ask both.
import { createWorld, describe, expect, it, learnSpell, ROGUE, playAs, type World } from "@wowkit/test-kit";
import { toggleTable } from "./table.helpers";
import {
    click,
    findButton,
    findEditor,
    HOLY_STRIKE,
    listEditorLines,
    listLines,
    MINE,
    openProcs,
    openWindow,
} from "./proc-row-window.helpers";

const EVISCERATE = { id: 2098, name: "Eviscerate", rank: 1, icon: 132292, isHarmful: true };
/** Evasion, a cooldown of 5 minutes. */
const EVASION = { id: 5277, name: "Evasion", rank: 1, icon: 136205, isHelpful: true, cooldownSeconds: 300 };
const EVASION_READY = { conditions: [{ type: "spellReady", value: EVASION.id }] };
const GREY = "|cff808080";
const COMBO_POINTS = "Combo points";
const SPELL_READY = "Spell off cooldown";

/** A rogue with Eviscerate on button 1, a row of their own on it with these rule sets; these combo points. */
function createRogue(ruleSets: unknown[], comboPoints: number, isInCombat = false): World {
    const world = createWorld(
        (state) => {
            playAs(state, ROGUE);
            learnSpell(state, EVISCERATE);
            learnSpell(state, EVASION);
            state.bars[1] = EVISCERATE.id;
            state.comboPoints = comboPoints;
            state.isInCombat = isInCombat;
        },
        {
            shouldUseProcRules: true,
            procRows: { own: [{ id: "own.1", spellId: EVISCERATE.id, ruleSets }], changed: {}, deleted: {}, isConverted: true },
        },
    );
    world.advance(1);
    return world;
}

const fivePoints = (isNot?: boolean) => [{ conditions: [{ type: "comboPoints", value: 5, isNot }] }];

describe("the Combo points condition", () => {
    it("lights the row at the points it asks for or more, in a fight too", () => {
        expect(createRogue(fivePoints(), 5).glowAlphasOn(1)).toEqual([1]);
        expect(createRogue(fivePoints(), 4).glowAlphasOn(1)).toEqual([]);
        expect(createRogue(fivePoints(), 5, true).glowAlphasOn(1)).toEqual([1]);
    });

    it("turned round by NOT, below them", () => {
        expect(createRogue(fivePoints(true), 4).glowAlphasOn(1)).toEqual([1]);
        expect(createRogue(fivePoints(true), 5).glowAlphasOn(1)).toEqual([]);
    });
});

describe("the Spell off cooldown condition", () => {
    it("lights the row while the other spell's cooldown is over, and not while it runs; NOT, the other way round", () => {
        const world = createRogue([EVASION_READY], 0);
        expect(world.glowAlphasOn(1)).toEqual([1]);
        world.state.cooldowns[EVASION.id] = { start: GetTime(), duration: 300 };
        world.advance(1);
        expect(world.glowAlphasOn(1)).toEqual([]);
        const notReady = createRogue([{ conditions: [{ type: "spellReady", value: EVASION.id, isNot: true }] }], 0);
        expect(notReady.glowAlphasOn(1)).toEqual([]);
        notReady.state.cooldowns[EVASION.id] = { start: GetTime(), duration: 300 };
        notReady.advance(1);
        expect(notReady.glowAlphasOn(1)).toEqual([1]);
    });
});

describe("the editor with Combo points and Spell off cooldown", () => {
    it("words combo points with their compare, and turns it round by its compare", () => {
        const world = openProcs([{ id: "own.1", spellId: HOLY_STRIKE.id, name: "mine", ruleSets: fivePoints() }]);
        const window = openWindow(world, MINE);
        expect(listLines(world, window)[0]!.words).toBe("Combo points: 5 or more");
        listLines(world, window)[0]!.frame.scripts.OnMouseUp!(listLines(world, window)[0]!.frame);
        const [line] = listEditorLines(world);
        expect([line!.type.text, line!.compare.text, line!.number.text]).toEqual([COMBO_POINTS, "at least", "5"]);
        world.pickFromMenu(line!.compare, "below");
        click(findButton(world, findEditor(world), "Save")!);
        expect(listLines(world, window)[0]!.words).toBe("Combo points: below 5");
        toggleTable();
    });

    it("does not count combo points among the 3 the game decides in a fight", () => {
        const gates = [
            { type: "myHealth", value: 35 },
            { type: "myMana", value: 50 },
            { type: "targetHealth", value: 20 },
            { type: "comboPoints", value: 3 },
        ];
        const world = openProcs([{ id: "own.1", spellId: HOLY_STRIKE.id, name: "mine", ruleSets: [{ conditions: gates }] }]);
        const window = openWindow(world, MINE);
        listLines(world, window)[0]!.frame.scripts.OnMouseUp!(listLines(world, window)[0]!.frame);
        expect(listEditorLines(world)[3]!.meaning).toBe("");
        const types = world.openMenu(listEditorLines(world)[0]!.type).map((choice) => choice.label);
        expect(types).toContain(COMBO_POINTS);
        expect(types).toContain(SPELL_READY);
        toggleTable();
    });

    it("offers the spells with a cooldown for Spell off cooldown, and words the one picked", () => {
        const world = openProcs([{ id: "own.1", spellId: HOLY_STRIKE.id, name: "mine", ruleSets: [EVASION_READY] }], {}, (state) =>
            learnSpell(state, EVASION),
        );
        const window = openWindow(world, MINE);
        expect(listLines(world, window)[0]!.words).toBe("Spell off cooldown: Evasion");
        listLines(world, window)[0]!.frame.scripts.OnMouseUp!(listLines(world, window)[0]!.frame);
        const spells = world.openMenu(listEditorLines(world)[0]!.value).map((choice) => choice.label);
        expect(spells).toEqual(["Evasion", "Other (ID)..."]);
        toggleTable();
    });

    it("lets an item's row ask both", () => {
        const world = openProcs([{ id: "own.1", spellId: 1000008008, itemId: 8008, ruleSets: fivePoints() }], {}, (state) => {
            state.bags[8008] = 1;
            state.itemNames[8008] = "Mana Ruby";
        });
        const window = openWindow(world, "Mana Ruby");
        listLines(world, window)[0]!.frame.scripts.OnMouseUp!(listLines(world, window)[0]!.frame);
        const types = world.openMenu(listEditorLines(world)[0]!.type).map((choice) => choice.label);
        expect(types).toContain(SPELL_READY);
        expect(types).toContain(COMBO_POINTS);
        expect(types).toContain(`${GREY}Usable (needs a spell)|r`);
        toggleTable();
    });
});

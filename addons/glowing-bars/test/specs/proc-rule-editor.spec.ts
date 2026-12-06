// The editor of a rule set, over the rules window: a new one from a starting point, one changed (NOT, a type, a buff by its
// ID, + And) keeping its Enabled and Log, a buff's stacks below a number written with the numbers, choices greyed with why,
// and Delete and Cancel.
import { describe, expect, it, learnSpell, type ClientState, type FakeFrame, type World } from "@wowkit/test-kit";
import { toggleTable } from "./table.helpers";
import {
    click,
    findButton,
    findEditor,
    HAMMER,
    HAMMER_ROW,
    HOLY_STRIKE,
    INSTANT,
    listEditorLines,
    listLines,
    MINE,
    openProcs,
    openWindow,
    readRows,
    typeInto,
    USABLE,
} from "./proc-row-window.helpers";

const ADD = "+ Add a rule set";
const SAVE = "Save";
const SHIELD = { id: 1297901, name: "Sacred Shield", rank: 1, icon: 1, isHelpful: true };
const GREY = "|cff808080";
const MANA_RUBY = 8008;
const LOW_START = "When my health or mana is low";

function pressEditor(world: World, text: string): void {
    click(findButton(world, findEditor(world), text)!);
}

describe("the editor of a new rule set", () => {
    it("starts from a starting point and adds the rule set at the end of the row's", () => {
        const world = openProcs();
        const window = openWindow(world, MINE);
        const points = world.openMenu(findButton(world, window, ADD)!).map((choice) => choice.label);
        expect(points).toEqual([
            "When a buff is on me",
            "When a buff has N stacks",
            LOW_START,
            "When the target's health is low",
            "When it's usable, instant or free",
            "Custom",
        ]);
        world.pickFromMenu(findButton(world, window, ADD)!, LOW_START);
        expect(findEditor(world).fontStrings.some((text) => text.text === "Holy Strike (mine): a rule set")).toBe(true);
        const [line] = listEditorLines(world);
        expect([line!.type.text, line!.compare.text, line!.number.text, line!.meaning]).toEqual([
            "My health",
            "below",
            "35",
            "In combat: fade only",
        ]);
        expect(findButton(world, findEditor(world), "Delete")).toBeUndefined();
        typeInto(line!.number, "40");
        pressEditor(world, SAVE);
        expect(readRows(world).own[0]!.ruleSets).toEqual([USABLE, INSTANT, { conditions: [{ type: "myHealth", value: 40 }] }]);
        expect(findEditor(world).isShown).toBe(false);
        expect(listLines(world, window).map((each) => each.words)[2]).toBe("My health below 40%");
        // Its Log off, as a built-in one's
        expect(listLines(world, window)[2]!.log.isChecked).toBe(false);
        toggleTable();
    });

    it("saves a number still being typed", () => {
        const world = openProcs();
        const window = openWindow(world, MINE);
        world.pickFromMenu(findButton(world, window, ADD)!, LOW_START);
        const number = listEditorLines(world)[0]!.number;
        (number as FakeFrame & { SetFocus(): void }).SetFocus();
        number.text = "50";
        pressEditor(world, SAVE);
        expect(readRows(world).own[0]!.ruleSets[2]).toEqual({ conditions: [{ type: "myHealth", value: 50 }] });
        toggleTable();
    });

    it("gives a number still being typed to its condition when its bin is clicked, not to the one after it", () => {
        const low = {
            conditions: [
                { type: "myHealth", value: 35 },
                { type: "myMana", value: 50 },
            ],
        };
        const world = openProcs([{ id: "own.1", spellId: HOLY_STRIKE.id, name: "mine", ruleSets: [low] }]);
        const window = openWindow(world, MINE);
        listLines(world, window)[0]!.frame.scripts.OnMouseUp!(listLines(world, window)[0]!.frame);
        const number = listEditorLines(world)[0]!.number;
        (number as FakeFrame & { SetFocus(): void }).SetFocus();
        number.text = "5";
        click(listEditorLines(world)[0]!.bin);
        pressEditor(world, SAVE);
        expect(readRows(world).own[0]!.ruleSets).toEqual([{ conditions: [{ type: "myMana", value: 50 }] }]);
        toggleTable();
    });

    it("writes a buff's stacks below a number with the numbers, the compare turning it round", () => {
        const world = openProcs(undefined, {}, (state) => learnSpell(state, SHIELD));
        const window = openWindow(world, MINE);
        world.pickFromMenu(findButton(world, window, ADD)!, "When a buff has N stacks");
        const save = findButton(world, findEditor(world), SAVE)!;
        expect(save.isEnabled).toBe(false);
        expect(listEditorLines(world)[0]!.meaning).toBe("Pick one first.");
        world.pickFromMenu(listEditorLines(world)[0]!.value, "Other (ID)...");
        typeInto(listEditorLines(world)[0]!.idBox, `${SHIELD.id}`);
        world.pickFromMenu(listEditorLines(world)[0]!.compare, "below");
        typeInto(listEditorLines(world)[0]!.number, "3");
        expect(save.isEnabled).toBe(true);
        click(save);
        expect(readRows(world).own[0]!.ruleSets[2]).toEqual({
            conditions: [{ type: "buffStacks", value: SHIELD.id, stacks: 3, isNot: true }],
        });
        expect(listLines(world, window)[2]!.words).toBe("Sacred Shield: below 3 stacks (0–2)");
        toggleTable();
    });
});

describe("the editor of an item's rule set", () => {
    it("adds a condition an item may ask with + And, and won't save one that asks a spell", () => {
        const setUp = (state: ClientState) => {
            state.itemNames[MANA_RUBY] = "Mana Ruby";
            state.bags[MANA_RUBY] = 1;
        };
        const lowMana = { conditions: [{ type: "myMana", value: 35 }] };
        const world = openProcs([{ id: "own.1", itemId: MANA_RUBY, ruleSets: [lowMana, USABLE] }], {}, setUp);
        const window = openWindow(world, "Mana Ruby");
        listLines(world, window)[0]!.frame.scripts.OnMouseUp!(listLines(world, window)[0]!.frame);
        pressEditor(world, "+ And");
        expect(listEditorLines(world)[1]!.type.text).toBe("My health");
        pressEditor(world, "Cancel");
        listLines(world, window)[1]!.frame.scripts.OnMouseUp!(listLines(world, window)[1]!.frame);
        expect(listEditorLines(world)[0]!.meaning).toBe("An item's row can't ask this.");
        expect(findButton(world, findEditor(world), SAVE)!.isEnabled).toBe(false);
        toggleTable();
    });
});

describe("the editor of a rule set there", () => {
    it("changes it, its Enabled and Log kept", () => {
        const world = openProcs(undefined, {}, (state) => learnSpell(state, SHIELD));
        const window = openWindow(world, HAMMER.name);
        click(listLines(world, window)[0]!.log, true);
        listLines(world, window)[0]!.frame.scripts.OnMouseUp!(listLines(world, window)[0]!.frame);
        expect(listEditorLines(world).map((line) => line.type.text)).toEqual(["Usable"]);
        world.pickFromMenu(listEditorLines(world)[0]!.not, "not");
        pressEditor(world, "+ And");
        world.pickFromMenu(listEditorLines(world)[1]!.type, "Buff up");
        world.pickFromMenu(listEditorLines(world)[1]!.value, "Other (ID)...");
        typeInto(listEditorLines(world)[1]!.idBox, `${SHIELD.id}`);
        pressEditor(world, SAVE);
        const conditions = [
            { type: "usable", isNot: true },
            { type: "buff", value: SHIELD.id },
        ];
        expect(readRows(world).changed[HAMMER_ROW]).toEqual([{ conditions, isLogged: true }]);
        expect(listLines(world, window)[0]!.words).toBe("not Usable AND Buff up: Sacred Shield");
        toggleTable();
    });

    it("greys what can't be picked, and says why", () => {
        const gates = [
            { type: "myHealth", value: 35 },
            { type: "myMana", value: 50 },
            { type: "targetHealth", value: 20 },
        ];
        const world = openProcs([
            { id: "own.1", spellId: HOLY_STRIKE.id, name: "mine", ruleSets: [{ conditions: [...gates, { type: "usable" }] }] },
        ]);
        const window = openWindow(world, MINE);
        listLines(world, window)[0]!.frame.scripts.OnMouseUp!(listLines(world, window)[0]!.frame);
        const types = world.openMenu(listEditorLines(world)[3]!.type).map((choice) => choice.label);
        expect(types).toContain(`${GREY}My health (3 in-combat conditions at most)|r`);
        expect(types).toContain(`${GREY}My stance or form (no stances or forms)|r`);
        expect(types[types.length - 1]).toBe(`${GREY}My talent tree (the row's Talent column does it)|r`);
        world.pickFromMenu(listEditorLines(world)[3]!.type, `${GREY}My health (3 in-combat conditions at most)|r`);
        expect(listEditorLines(world)[3]!.type.text).toBe("Usable");
        const nots = world.openMenu(listEditorLines(world)[0]!.not).map((choice) => choice.label);
        expect(nots).toEqual(["-", `${GREY}not (at least / below does it)|r`]);
        toggleTable();
    });

    it("deletes it for the window's Undo, and Cancel leaves it as it was", () => {
        const world = openProcs();
        const window = openWindow(world, MINE);
        listLines(world, window)[0]!.frame.scripts.OnMouseUp!(listLines(world, window)[0]!.frame);
        click(listEditorLines(world)[0]!.bin);
        expect(findButton(world, findEditor(world), SAVE)!.isEnabled).toBe(false);
        pressEditor(world, "Cancel");
        expect(readRows(world).own[0]!.ruleSets).toEqual([USABLE, INSTANT]);
        listLines(world, window)[1]!.frame.scripts.OnMouseUp!(listLines(world, window)[1]!.frame);
        pressEditor(world, "Delete");
        expect(readRows(world).own[0]!.ruleSets).toEqual([USABLE]);
        click(findButton(world, window, "Undo")!);
        expect(readRows(world).own[0]!.ruleSets).toEqual([USABLE, INSTANT]);
        toggleTable();
    });
});

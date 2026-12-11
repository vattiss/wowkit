// A spell or an item dragged onto an ID box, or shift-clicked into it while it has the focus, goes in as the ID the box
// wants: the table's add row takes a spell's ID, an item's ID for the low stock, an item's Use spell for a weapon buff, and
// for a proc row (the proc rules on) an item's ID, taken as the item's; the rule editor's "Other (ID)..." box takes a spell's ID at once.
// A button dragged off an action bar goes back to its slot once the box has its ID. What is left in the add row, not added,
// goes when another tab is shown.
import { createWorld, describe, expect, it, playAs, PRIEST, type FakeFrame, type World } from "@wowkit/test-kit";
import { findAddRowOf, showTab, toggleTable } from "./table.helpers";
import { click, findButton, findEditor, listEditorLines, MINE, openProcs, openWindow, readRows } from "./proc-row-window.helpers";

const SMITE = 585;
const SHIELD = 1297901;
const MANA_RUBY = 8008;
const RUBY_LINK = "|cff1eff00|Hitem:8008::::::::60:::::|h[Mana Ruby]|h|r";
const RUBY_TEXT = `${MANA_RUBY}`;
const SHIELD_LINK = "|cff71d5ff|Hspell:1297901:0|h[Sacred Shield]|h|r";
const STONE = 2862;
const STONE_SPELL = 2828;
const READY_COOLDOWN = "Ready cooldown";

function openTable(): World {
    const world = createWorld((state) => {
        playAs(state, PRIEST);
        state.itemUseSpells[STONE] = STONE_SPELL;
        state.bars[1] = SMITE;
        state.barItems[2] = MANA_RUBY;
        state.bars[3] = SHIELD;
    });
    world.advance(1);
    toggleTable();
    return world;
}

/** The add row's ID box with this type picked on this tab. */
function findAddBox(world: World, tab: string, type: string): FakeFrame {
    const { box, reminderType } = findAddRowOf(world, tab);
    world.pickFromMenu(reminderType, type);
    box.text = "";
    return box;
}

function focus(box: FakeFrame): void {
    (box as FakeFrame & { SetFocus(): void }).SetFocus();
}

describe("a spell or an item dragged onto the table's add row", () => {
    it("goes in as the ID the type picked takes, the cursor emptied", () => {
        const world = openTable();
        const cooldown = findAddBox(world, "Cooldowns", READY_COOLDOWN);
        world.dropOnto(cooldown, { type: "spell", spellId: SMITE });
        expect([cooldown.text, world.state.cursor]).toEqual([`${SMITE}`, undefined]);
        world.dropOnto(cooldown, { type: "item", itemId: MANA_RUBY, link: RUBY_LINK });
        expect(cooldown.text).toBe(`${SMITE}`);
        expect(world.state.cursor).toBeDefined();
        const stock = findAddBox(world, "Consumables", "Low stock");
        world.dropOnto(stock, { type: "item", itemId: MANA_RUBY, link: RUBY_LINK });
        expect(stock.text).toBe(`${MANA_RUBY}`);
        world.dropOnto(stock, { type: "spell", spellId: SMITE });
        expect(stock.text).toBe(`${MANA_RUBY}`);
        const weapon = findAddBox(world, "Buffs", "Weapon buff");
        world.dropOnto(weapon, { type: "item", itemId: STONE });
        expect(weapon.text).toBe(`${STONE_SPELL}`);
        toggleTable();
    });

    it("goes into a proc row as the item's ID, and Add makes the item's row of it", () => {
        const world = openProcs([], {}, (state) => {
            state.itemNames[MANA_RUBY] = "Mana Ruby";
        });
        const { box, add } = findAddRowOf(world, "Procs");
        world.dropOnto(box, { type: "spell", spellId: SHIELD });
        expect(box.text).toBe(`${SHIELD}`);
        world.dropOnto(box, { type: "item", itemId: MANA_RUBY, link: RUBY_LINK });
        expect(box.text).toBe(RUBY_TEXT);
        click(add);
        expect((readRows(world).own[0] as { itemId?: number }).itemId).toBe(MANA_RUBY);
        toggleTable();
    });
});

describe("a button dragged off an action bar onto the table's add row", () => {
    it("goes in as its ID and back to its slot on the bar, the cursor emptied", () => {
        const world = openTable();
        const cooldown = findAddBox(world, "Cooldowns", READY_COOLDOWN);
        world.dragFromBar(1, cooldown);
        expect([cooldown.text, world.state.bars[1], world.state.cursor]).toEqual([`${SMITE}`, SMITE, undefined]);
        const stock = findAddBox(world, "Consumables", "Low stock");
        world.dragFromBar(2, stock);
        expect([stock.text, world.state.barItems[2], world.state.cursor]).toEqual([`${MANA_RUBY}`, MANA_RUBY, undefined]);
        toggleTable();
    });

    it("stays on the cursor when the box does not take it, and a spell let go at once is not put back", () => {
        const world = openTable();
        const stock = findAddBox(world, "Consumables", "Low stock");
        world.dragFromBar(1, stock);
        expect([stock.text, world.state.cursor]).toEqual(["", { type: "spell", spellId: SMITE }]);
        expect(world.state.bars[1]).toBeUndefined();
        ClearCursor();
        const cooldown = findAddBox(world, "Cooldowns", READY_COOLDOWN);
        world.dropOnto(cooldown, { type: "spell", spellId: SMITE });
        expect([cooldown.text, world.state.cursor]).toEqual([`${SMITE}`, undefined]);
        expect(world.state.bars[1]).toBeUndefined();
        toggleTable();
    });
});

describe("a spell dropped onto the add row and not added", () => {
    it("goes when another tab is shown", () => {
        const world = openTable();
        const cooldown = findAddBox(world, "Cooldowns", READY_COOLDOWN);
        world.dropOnto(cooldown, { type: "spell", spellId: SMITE });
        expect(cooldown.text).toBe(`${SMITE}`);
        showTab(world, "Buffs");
        showTab(world, "Cooldowns");
        expect(findAddRowOf(world, "Cooldowns").box.text).toBe("");
        toggleTable();
    });
});

describe("a button dragged off an action bar and swapped with another", () => {
    it("is not put back in its old slot when the same spell comes from elsewhere", () => {
        const world = openTable();
        PickupAction(1);
        world.fire("CURSOR_CHANGED");
        PlaceAction(3);
        world.fire("CURSOR_CHANGED");
        expect([world.state.bars[3], world.state.cursor]).toEqual([SMITE, { type: "spell", spellId: SHIELD }]);
        const cooldown = findAddBox(world, "Cooldowns", READY_COOLDOWN);
        world.dropOnto(cooldown, { type: "spell", spellId: SMITE });
        expect([cooldown.text, world.state.cursor]).toEqual([`${SMITE}`, undefined]);
        expect(world.state.bars[1]).toBeUndefined();
        toggleTable();
    });
});

describe("a spell or an item shift-clicked", () => {
    it("goes into the add row only while it has the focus, as its type takes it", () => {
        const world = openTable();
        const stock = findAddBox(world, "Consumables", "Low stock");
        world.shiftClickLink(RUBY_LINK);
        expect(stock.text).toBe("");
        focus(stock);
        world.shiftClickLink(RUBY_LINK);
        expect(stock.text).toBe(`${MANA_RUBY}`);
        toggleTable();
    });

    it("goes into a proc row's add row as the item's ID", () => {
        const world = openProcs([]);
        const { box } = findAddRowOf(world, "Procs");
        focus(box);
        world.shiftClickLink(RUBY_LINK);
        expect(box.text).toBe(RUBY_TEXT);
        toggleTable();
    });
});

describe("the rule editor's Other (ID) box", () => {
    it("takes a spell dragged onto it or shift-clicked, as its ID, at once", () => {
        const world = openProcs();
        const window = openWindow(world, MINE);
        world.pickFromMenu(findButton(world, window, "+ Add a rule set")!, "When a buff is on me");
        world.pickFromMenu(listEditorLines(world)[0]!.value, "Other (ID)...");
        world.dropOnto(listEditorLines(world)[0]!.idBox, { type: "spell", spellId: SMITE });
        expect(listEditorLines(world)[0]!.value.text).not.toBe("Choose...");
        world.shiftClickLink(SHIELD_LINK);
        click(findButton(world, findEditor(world), "Save")!);
        expect(readRows(world).own[0]!.ruleSets[2]).toEqual({ conditions: [{ type: "buff", value: SHIELD }] });
        toggleTable();
    });

    it("stays, empty, when it lets go as the spellbook is clicked, for the spell to be dragged onto it", () => {
        const world = openProcs();
        const window = openWindow(world, MINE);
        world.pickFromMenu(findButton(world, window, "+ Add a rule set")!, "When a buff is on me");
        world.pickFromMenu(listEditorLines(world)[0]!.value, "Other (ID)...");
        const idBox = listEditorLines(world)[0]!.idBox;
        (idBox as FakeFrame & { ClearFocus(): void }).ClearFocus();
        expect([idBox.isShown, listEditorLines(world)[0]!.value.isShown]).toEqual([true, false]);
        world.dropOnto(idBox, { type: "spell", spellId: SMITE });
        click(findButton(world, findEditor(world), "Save")!);
        expect(readRows(world).own[0]!.ruleSets[2]).toEqual({ conditions: [{ type: "buff", value: SMITE }] });
        toggleTable();
    });
});

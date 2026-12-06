// What a spell or an item put into an ID box shows before it is added: the table's add row says beside Add what it would add
// (its icon and name, an item by its ID until the game has loaded it, or that there is none); a box that would take what is
// held on the cursor lights up; the rule editor's value button shows the spell's icon before its name.
import { describe, expect, it, type ClientState, type FakeFrame, type World } from "@wowkit/test-kit";
import { findAddRowOf, toggleTable } from "./table.helpers";
import { click, findButton, HOLY_STRIKE, listEditorLines, MINE, openProcs, openWindow } from "./proc-row-window.helpers";

const MANA_RUBY = 8008;
const RUBY_NAME = "Mana Ruby";
const RUBY_LINK = "|cff1eff00|Hitem:8008::::::::60:::::|h[Mana Ruby]|h|r";
const HOLY_STRIKE_HELD = { type: "spell", spellId: HOLY_STRIKE.id } as const;
const RUBY_HELD = { type: "item", itemId: MANA_RUBY, link: RUBY_LINK } as const;
const LIGHT = "Interface\\Buttons\\ButtonHilight-Square";
const UNKNOWN_ICON = 134400;
const NO_PREVIEW = { text: undefined, icon: undefined };

/** The add row's ID box with this type picked on this tab, emptied. */
function findAddBox(world: World, tab: string, type: string): FakeFrame {
    const { box, reminderType } = findAddRowOf(world, tab);
    world.pickFromMenu(reminderType, type);
    typeIn(box, "");
    return box;
}

/** The player types it in. */
function typeIn(box: FakeFrame, text: string): void {
    box.text = text;
    box.scripts.OnTextChanged!(box, true);
}

/** What the add row shows beside Add: its text and its icon (each while shown); the last text and texture of the row. */
function readPreview(box: FakeFrame): { text: string | undefined; icon: unknown } {
    const label = box.parent!.fontStrings[box.parent!.fontStrings.length - 1]!;
    const icon = box.parent!.textures[box.parent!.textures.length - 1]!;
    return { text: label.isShown ? label.text : undefined, icon: icon.isShown ? icon.file : undefined };
}

/** The player picks it up (the game tells of the cursor's change). */
function hold(world: World, held: ClientState["cursor"]): void {
    world.state.cursor = held;
    world.fire("CURSOR_CHANGED");
}

function isLit(box: FakeFrame): boolean {
    return box.textures.some((texture) => texture.file === LIGHT && texture.isShown);
}

describe("what the table's add row would add, beside Add", () => {
    it("shows the spell of the ID typed with its icon, that there is none, and nothing while empty", () => {
        const world = openProcs([]);
        const box = findAddBox(world, "Cooldowns", "Ready cooldown");
        typeIn(box, `${HOLY_STRIKE.id}`);
        expect(readPreview(box)).toEqual({ text: HOLY_STRIKE.name, icon: HOLY_STRIKE.icon });
        typeIn(box, "999999");
        expect(readPreview(box)).toEqual({ text: "No spell with this ID", icon: undefined });
        typeIn(box, "");
        expect(readPreview(box)).toEqual(NO_PREVIEW);
        toggleTable();
    });

    it("shows an item dropped in for the low stock by its ID until the game has loaded it", () => {
        const world = openProcs([]);
        const box = findAddBox(world, "Consumables", "Low stock");
        world.dropOnto(box, RUBY_HELD);
        expect(readPreview(box)).toEqual({ text: `Item ${MANA_RUBY}`, icon: UNKNOWN_ICON });
        // Asked once, and another item's data coming in is not its own
        world.fire("GET_ITEM_INFO_RECEIVED", MANA_RUBY, false);
        typeIn(box, `${MANA_RUBY}`);
        expect(world.state.itemLoadRequests.filter((itemId) => itemId === MANA_RUBY)).toEqual([MANA_RUBY]);
        world.state.itemNames[MANA_RUBY] = RUBY_NAME;
        world.fire("GET_ITEM_INFO_RECEIVED", MANA_RUBY + 1, true);
        expect(readPreview(box).text).toBe(`Item ${MANA_RUBY}`);
        world.fire("GET_ITEM_INFO_RECEIVED", MANA_RUBY, true);
        expect(readPreview(box).text).toBe(RUBY_NAME);
        toggleTable();
    });

    it("reads a proc row's box as Add does: a spell by its name, an item by its link, none found; nothing once added", () => {
        const world = openProcs([], {}, (state) => {
            state.itemNames[MANA_RUBY] = RUBY_NAME;
        });
        const { box, add } = findAddRowOf(world, "Procs");
        typeIn(box, HOLY_STRIKE.name);
        expect(readPreview(box)).toEqual({ text: HOLY_STRIKE.name, icon: HOLY_STRIKE.icon });
        typeIn(box, RUBY_LINK);
        expect(readPreview(box).text).toBe(RUBY_NAME);
        typeIn(box, "Nothing such");
        expect(readPreview(box)).toEqual({ text: "Not found", icon: undefined });
        typeIn(box, HOLY_STRIKE.name);
        click(add);
        expect(readPreview(box)).toEqual(NO_PREVIEW);
        toggleTable();
    });
});

describe("a spell or an item held on the cursor", () => {
    it("lights the add row's box while its type takes it, not after the drop", () => {
        const world = openProcs([]);
        const cooldown = findAddBox(world, "Cooldowns", "Ready cooldown");
        hold(world, HOLY_STRIKE_HELD);
        expect(isLit(cooldown)).toBe(true);
        hold(world, RUBY_HELD);
        expect(isLit(cooldown)).toBe(false);
        const stock = findAddBox(world, "Consumables", "Low stock");
        hold(world, RUBY_HELD);
        expect(isLit(stock)).toBe(true);
        hold(world, undefined);
        expect(isLit(stock)).toBe(false);
        hold(world, RUBY_HELD);
        world.dropOnto(stock, RUBY_HELD);
        expect(isLit(stock)).toBe(false);
        toggleTable();
    });

    it("lights the rule editor's Other (ID) box for a spell, only while it shows", () => {
        const world = openProcs();
        const window = openWindow(world, MINE);
        world.pickFromMenu(findButton(world, window, "+ Add a rule set")!, "When a buff is on me");
        hold(world, HOLY_STRIKE_HELD);
        expect(isLit(listEditorLines(world)[0]!.idBox)).toBe(false);
        world.pickFromMenu(listEditorLines(world)[0]!.value, "Other (ID)...");
        hold(world, HOLY_STRIKE_HELD);
        expect(isLit(listEditorLines(world)[0]!.idBox)).toBe(true);
        hold(world, RUBY_HELD);
        expect(isLit(listEditorLines(world)[0]!.idBox)).toBe(false);
        toggleTable();
    });
});

describe("the rule editor's value button", () => {
    it("shows the spell's icon before its name", () => {
        const world = openProcs();
        const window = openWindow(world, MINE);
        world.pickFromMenu(findButton(world, window, "+ Add a rule set")!, "When a buff is on me");
        world.pickFromMenu(listEditorLines(world)[0]!.value, "Other (ID)...");
        world.dropOnto(listEditorLines(world)[0]!.idBox, HOLY_STRIKE_HELD);
        expect(listEditorLines(world)[0]!.value.text).toBe(`|T${HOLY_STRIKE.icon}:14:14|t ${HOLY_STRIKE.name}`);
        toggleTable();
    });
});

// A proc row on an item in the options (the proc rules, beta, #110): added by the item's link, its ID (where no spell has
// it) or its name; its row and window named after the item; what asks something of a spell greyed in its window and editor;
// and its glow explained in the item's tooltip.
import { describe, expect, it, type ClientState, type World } from "@wowkit/test-kit";
import { findAddRowOf, findLabel, toggleTable } from "./table.helpers";
import { click, findButton, findEditor, listEditorLines, listLines, openProcs, openWindow, readRows } from "./proc-row-window.helpers";

const MANA_RUBY = 8008;
const RUBY = "Mana Ruby";
const LOW_MANA = { conditions: [{ type: "myMana", value: 35 }] };
const GREY = "|cff808080";
const USABLE_POINT = "When it's usable, instant or free";
const LOW_POINT = "When my health or mana is low";
const NEEDS_SPELL = "(needs a spell)|r";

/** The Mana Ruby in the bags and on button 1, the game knowing it by its name; the mana as given. */
function haveRuby(mana: number): (state: ClientState) => void {
    return (state) => {
        state.bags[MANA_RUBY] = 1;
        state.barItems[1] = MANA_RUBY;
        state.itemNames[MANA_RUBY] = RUBY;
        state.itemIds[RUBY] = MANA_RUBY;
        state.mana = { current: mana, max: 1000 };
    };
}

function addRow(world: World, text: string): void {
    const { box, add } = findAddRowOf(world, "Procs");
    box.text = text;
    click(add);
}

function openRuby(ruleSets: unknown[] = [LOW_MANA], mana = 1000): World {
    return openProcs([{ id: "own.1", spellId: 1000000000 + MANA_RUBY, itemId: MANA_RUBY, ruleSets }], {}, haveRuby(mana));
}

describe("adding a proc row on an item", () => {
    it("takes the item's link, and names the row and its window after it", () => {
        const world = openProcs([], {}, haveRuby(1000));
        addRow(world, `|cff1eff00|Hitem:${MANA_RUBY}::::::::|h[${RUBY}]|h|r`);
        expect(readRows(world).own).toEqual([{ id: "own.1", spellId: 1000000000 + MANA_RUBY, itemId: MANA_RUBY, ruleSets: [] }]);
        const window = world.frames.find((frame) => frame.name === "GlowingBarsProcRow")!;
        expect(window.fontStrings.some((text) => text.text === RUBY)).toBe(true);
        // On the Procs tab: a row with its switch, not only the window's title
        const row = findLabel(world, RUBY)!.parent;
        expect(world.frames.some((frame) => frame.parent === row && frame.frameType === "CheckButton")).toBe(true);
        toggleTable();
    });

    it("takes an ID no spell has as the item's, and the item's name; refuses what is neither", () => {
        const byId = openProcs([], {}, haveRuby(1000));
        addRow(byId, `${MANA_RUBY}`);
        expect(readRows(byId).own[0]!).toEqual({ id: "own.1", spellId: 1000000000 + MANA_RUBY, itemId: MANA_RUBY, ruleSets: [] });
        toggleTable();
        const byName = openProcs([], {}, haveRuby(1000));
        addRow(byName, "Nonsense");
        expect(byName.notice()).toContain("No spell or item found for 'Nonsense'");
        addRow(byName, RUBY);
        expect((readRows(byName).own[0] as { itemId?: number }).itemId).toBe(MANA_RUBY);
        toggleTable();
    });
});

describe("the window of a proc row on an item", () => {
    it("greys the starting points that ask something of a spell", () => {
        const world = openRuby([]);
        const window = openWindow(world, RUBY);
        expect(findButton(world, window, USABLE_POINT)!.isEnabled).toBe(false);
        expect(findButton(world, window, LOW_POINT)!.isEnabled).toBe(true);
        toggleTable();
    });

    it("greys them in its list of rule sets to add and in its editor's types, saying why", () => {
        const world = openRuby();
        const window = openWindow(world, RUBY);
        const points = world.openMenu(findButton(world, window, "+ Add a rule set")!).map((choice) => choice.label);
        expect(points).toContain(`${GREY}${USABLE_POINT} ${NEEDS_SPELL}`);
        expect(points).toContain(LOW_POINT);
        listLines(world, window)[0]!.frame.scripts.OnMouseUp!(listLines(world, window)[0]!.frame);
        const types = world.openMenu(listEditorLines(world)[0]!.type).map((choice) => choice.label);
        expect(types).toContain(`${GREY}Usable ${NEEDS_SPELL}`);
        expect(types).toContain("My mana");
        expect(findEditor(world).isShown).toBe(true);
        toggleTable();
    });
});

describe("the tooltip of an item a proc row lights", () => {
    it("says which row lights it and why", () => {
        const world = openRuby([LOW_MANA], 100);
        expect(world.tooltipLines("item", MANA_RUBY).join("\n")).toContain(`${RUBY}: My mana below 35%`);
        toggleTable();
    });
});

// What a spell or an item put into an ID box shows before it is added: the table's add row says beside Add what it would add
// (its icon and name, an item by its ID until the game has loaded it, or that there is none); a box that would take what is
// held on the cursor lights up; the rule editor's value button shows the spell's icon before its name.
import { describe, expect, it, learnSpell, type ClientState, type FakeFrame, type World } from "@wowkit/test-kit";
import { findAddRowOf, findLabel, showTab, toggleTable } from "./table.helpers";
import { click, findButton, HAMMER, HOLY_STRIKE, listEditorLines, MINE, openProcs, openWindow, readRows } from "./proc-row-window.helpers";

const MANA_RUBY = 8008;
const RUBY_NAME = "Mana Ruby";
const RUBY_ITEM = `${RUBY_NAME} (item)`;
/** A spell with the Mana Ruby's ID. */
const RUBY_TWIN = { id: MANA_RUBY, name: "Ruby Twin", rank: 1, icon: 135000 };
/** A sharpening stone, and the Use spell a weapon buff takes of it. */
const STONE = 2862;
const SHARPEN = { id: 2828, name: "Sharpen Blade", rank: 1, icon: 135001 };
const RUBY_LINK = "|cff1eff00|Hitem:8008::::::::60:::::|h[Mana Ruby]|h|r";
const HOLY_STRIKE_HELD = { type: "spell", spellId: HOLY_STRIKE.id } as const;
const RUBY_HELD = { type: "item", itemId: MANA_RUBY, link: RUBY_LINK } as const;
const LIGHT = "Interface\\Buttons\\ButtonHilight-Square";
const UNKNOWN_ICON = 134400;
const NO_PREVIEW = { text: undefined, icon: undefined };
const NO_SPELL = "No spell with this ID";
const ADD_RULE_SET = "+ Add a rule set";
const BUFF_UP = "When a buff is on me";
const OTHER_ID = "Other (ID)...";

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

/** What a preview shows: its text and its icon (each while shown), the last text and texture of the frame it is in. */
function readPreview(frame: FakeFrame): { text: string | undefined; icon: unknown } {
    const label = frame.fontStrings[frame.fontStrings.length - 1]!;
    const icon = frame.textures[frame.textures.length - 1]!;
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
        expect(readPreview(box.parent!)).toEqual({ text: HOLY_STRIKE.name, icon: HOLY_STRIKE.icon });
        typeIn(box, "999999");
        expect(readPreview(box.parent!)).toEqual({ text: NO_SPELL, icon: undefined });
        typeIn(box, "");
        expect(readPreview(box.parent!)).toEqual(NO_PREVIEW);
        toggleTable();
    });

    it("shows an item dropped in for the low stock by its ID until the game has loaded it", () => {
        const world = openProcs([]);
        const box = findAddBox(world, "Consumables", "Low stock");
        world.dropOnto(box, RUBY_HELD);
        expect(readPreview(box.parent!)).toEqual({ text: `Item ${MANA_RUBY}`, icon: UNKNOWN_ICON });
        // Asked once, and another item's data coming in is not its own
        world.fire("GET_ITEM_INFO_RECEIVED", MANA_RUBY, false);
        typeIn(box, `${MANA_RUBY}`);
        expect(world.state.itemLoadRequests.filter((itemId) => itemId === MANA_RUBY)).toEqual([MANA_RUBY]);
        world.state.itemNames[MANA_RUBY] = RUBY_NAME;
        world.fire("GET_ITEM_INFO_RECEIVED", MANA_RUBY + 1, true);
        expect(readPreview(box.parent!).text).toBe(`Item ${MANA_RUBY}`);
        world.fire("GET_ITEM_INFO_RECEIVED", MANA_RUBY, true);
        expect(readPreview(box.parent!).text).toBe(RUBY_NAME);
        toggleTable();
    });

    it("reads a proc row's box as Add does, saying which: a spell by its name, an item by its link, none found; nothing once added", () => {
        const world = openProcs([], {}, (state) => {
            state.itemNames[MANA_RUBY] = RUBY_NAME;
        });
        const { box, add } = findAddRowOf(world, "Procs");
        typeIn(box, HOLY_STRIKE.name);
        expect(readPreview(box.parent!)).toEqual({ text: `${HOLY_STRIKE.name} (spell)`, icon: HOLY_STRIKE.icon });
        typeIn(box, RUBY_LINK);
        expect(readPreview(box.parent!).text).toBe(RUBY_ITEM);
        typeIn(box, "Nothing such");
        expect(readPreview(box.parent!)).toEqual({ text: "Not found", icon: undefined });
        typeIn(box, HOLY_STRIKE.name);
        click(add);
        expect(readPreview(box.parent!)).toEqual(NO_PREVIEW);
        toggleTable();
    });

    it("takes an item dropped in as the item even where a spell has its ID, until the box is typed in", () => {
        const world = openProcs([], {}, (state) => {
            state.itemNames[MANA_RUBY] = RUBY_NAME;
            learnSpell(state, RUBY_TWIN);
        });
        const { box, add } = findAddRowOf(world, "Procs");
        world.dropOnto(box, RUBY_HELD);
        expect([box.text, readPreview(box.parent!).text]).toEqual([`${MANA_RUBY}`, RUBY_ITEM]);
        click(add);
        expect((readRows(world).own[0] as { itemId?: number }).itemId).toBe(MANA_RUBY);
        world.dropOnto(box, RUBY_HELD);
        typeIn(box, `${MANA_RUBY}`);
        expect(readPreview(box.parent!).text).toBe(`${RUBY_TWIN.name} (spell)`);
        toggleTable();
    });

    it("does not take a weapon buff's Use spell, left by an item dropped, as the item on the Procs tab", () => {
        const world = openProcs([], {}, (state) => {
            state.itemUseSpells[STONE] = SHARPEN.id;
            learnSpell(state, SHARPEN);
        });
        const box = findAddBox(world, "Buffs", "Weapon buff");
        world.dropOnto(box, { type: "item", itemId: STONE });
        showTab(world, "Procs");
        expect([box.text, readPreview(box.parent!).text]).toEqual([`${SHARPEN.id}`, `${SHARPEN.name} (spell)`]);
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
        world.pickFromMenu(findButton(world, window, ADD_RULE_SET)!, BUFF_UP);
        hold(world, HOLY_STRIKE_HELD);
        expect(isLit(listEditorLines(world)[0]!.idBox)).toBe(false);
        world.pickFromMenu(listEditorLines(world)[0]!.value, OTHER_ID);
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
        world.pickFromMenu(findButton(world, window, ADD_RULE_SET)!, BUFF_UP);
        world.pickFromMenu(listEditorLines(world)[0]!.value, OTHER_ID);
        world.dropOnto(listEditorLines(world)[0]!.idBox, HOLY_STRIKE_HELD);
        expect(listEditorLines(world)[0]!.value.text).toBe(`|T${HOLY_STRIKE.icon}:14:14|t ${HOLY_STRIKE.name}`);
        toggleTable();
    });
});

describe("the rule editor's Other (ID) box", () => {
    it("shows beside it the spell its ID is, or that there is none", () => {
        const world = openProcs();
        const window = openWindow(world, MINE);
        world.pickFromMenu(findButton(world, window, ADD_RULE_SET)!, BUFF_UP);
        world.pickFromMenu(listEditorLines(world)[0]!.value, OTHER_ID);
        const box = listEditorLines(world)[0]!.idBox;
        world.dropOnto(box, HOLY_STRIKE_HELD);
        expect(readPreview(box)).toEqual({ text: HOLY_STRIKE.name, icon: HOLY_STRIKE.icon });
        typeIn(box, "999999");
        expect(readPreview(box)).toEqual({ text: NO_SPELL, icon: undefined });
        toggleTable();
    });
});

describe("a row's Spell ID box", () => {
    const HAMMER_ELSEWHERE = { ...HAMMER, id: 777002 };

    function openRows(): World {
        const world = openProcs(
            [],
            { shouldUseProcRules: false, isTableAdvanced: true, addedSpells: [{ id: MANA_RUBY, reminderType: "lowStock" }] },
            (state) => {
                state.spells[HAMMER_ELSEWHERE.id] = HAMMER_ELSEWHERE;
                state.itemNames[MANA_RUBY] = RUBY_NAME;
            },
        );
        showTab(world, "Procs");
        return world;
    }

    function findIdBox(world: World, label: string): FakeFrame {
        const row = findLabel(world, label)!.parent;
        return world.frames.filter((frame) => frame.parent === row && frame.frameType === "EditBox")[1]!;
    }

    function readTip(world: World): string | undefined {
        const tip = world.findFrame((frame) => frame.name === "GameTooltip");
        return tip?.isShown === true ? tip.text : undefined;
    }

    it("takes a spell dropped onto it at once; a row whose ID can't change takes none and does not light", () => {
        const world = openRows();
        world.dropOnto(findIdBox(world, HAMMER.name), { type: "spell", spellId: HAMMER_ELSEWHERE.id });
        expect((world.getSavedSettings()!.idOverrides as Record<string, number>)[`${HAMMER.id}`]).toBe(HAMMER_ELSEWHERE.id);
        expect(findIdBox(world, HAMMER.name).text).toBe(`${HAMMER_ELSEWHERE.id}`);
        hold(world, HOLY_STRIKE_HELD);
        expect(isLit(findIdBox(world, HAMMER.name))).toBe(true);
        showTab(world, "Consumables");
        const stock = findIdBox(world, RUBY_NAME);
        hold(world, HOLY_STRIKE_HELD);
        expect(isLit(stock)).toBe(false);
        world.dropOnto(stock, HOLY_STRIKE_HELD);
        expect(stock.text).toBe(`${MANA_RUBY}`);
        toggleTable();
    });

    it("says over it which spell an ID typed is, or that there is none, until it is let go", () => {
        const world = openRows();
        const box = findIdBox(world, HAMMER.name);
        typeIn(box, `${HOLY_STRIKE.id}`);
        expect(readTip(world)).toBe(`|T${HOLY_STRIKE.icon}:16:16|t ${HOLY_STRIKE.name}`);
        typeIn(box, "999999");
        expect(readTip(world)).toBe(NO_SPELL);
        box.scripts.OnEditFocusLost!(box);
        expect(readTip(world)).toBeUndefined();
        // Another frame's tooltip by the time it is let go stays
        typeIn(box, `${HOLY_STRIKE.id}`);
        const tip = world.findFrame((frame) => frame.name === "GameTooltip") as FakeFrame & { SetOwner(owner: FakeFrame): void };
        tip.SetOwner(findLabel(world, HAMMER.name)!);
        tip.SetText(HAMMER.name);
        box.scripts.OnEditFocusLost!(box);
        expect(readTip(world)).toBe(HAMMER.name);
        toggleTable();
    });
});

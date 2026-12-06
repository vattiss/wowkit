// The add row of the Procs tab with the proc rules on: a row of the player's by a spell's name, link or ID and a name of its
// own, its window opening on the starting points; a spell not found and a name the spell has already refused. Off, the add
// row is as it was.
import { createWorld, describe, expect, it, learnSpell, PALADIN, playAs, type FakeFrame, type World } from "@wowkit/test-kit";
import { findAddRowOf, findLabel, toggleTable } from "./table.helpers";
import { click, findButton, findEditor, HAMMER, HOLY_STRIKE, openProcs, readRows, USABLE } from "./proc-row-window.helpers";

const PROCS = "Procs";
const ROW_HEADER = "Add Spell or Item by ID";
const ROW_TIP = "A spell or item by its ID, name or link, or drag it in. A name gives the spell another row: Fire Blast (Heating Up).";

/** The add row's Name box: the second box in it. */
function findNameBox(world: World, box: FakeFrame): FakeFrame {
    return world.frames.filter((frame) => frame.parent === box.parent && frame.frameType === "EditBox")[1]!;
}

/** Is there a text of these words on the screen (the add row's header, its tip)? */
function hasShownText(world: World, words: string): boolean {
    return world.frames.some((frame) => frame.isShown && frame.fontStrings.some((text) => text.isShown && text.text === words));
}

function addRow(world: World, text: string, name: string): void {
    const { box, add } = findAddRowOf(world, PROCS);
    box.text = text;
    findNameBox(world, box).text = name;
    click(add);
}

describe("the add row of the Procs tab with the proc rules on", () => {
    it("adds a row of the player's by its spell's name and a name of its own, its window on the starting points", () => {
        const world = openProcs([]);
        const { box } = findAddRowOf(world, PROCS);
        expect(findNameBox(world, box).isShown).toBe(true);
        addRow(world, `${HOLY_STRIKE.name} (Rank 1)`, "burst");
        expect(readRows(world).own).toEqual([{ id: "own.1", spellId: HOLY_STRIKE.id, name: "burst", ruleSets: [] }]);
        const window = world.frames.find((frame) => frame.name === "GlowingBarsProcRow")!;
        expect(window.isShown).toBe(true);
        expect(window.fontStrings.some((text) => text.text === "Holy Strike (burst)")).toBe(true);
        click(findButton(world, window, "When it's usable, instant or free")!);
        click(findButton(world, findEditor(world), "Save")!);
        expect(readRows(world).own[0]!.ruleSets).toEqual([USABLE]);
        expect(findButton(world, window, "When it's usable, instant or free")).toBeUndefined();
        expect(findLabel(world, "Holy Strike (burst)")).toBeDefined();
        toggleTable();
    });

    it("has the Name box where the type was, before Add, and says what it takes", () => {
        const world = openProcs([]);
        const { box, reminderType, add } = findAddRowOf(world, PROCS);
        expect(reminderType.isShown).toBe(false);
        expect(findNameBox(world, box).anchorX!).toBeGreaterThan(box.anchorX!);
        expect(add.anchorX!).toBeGreaterThan(findNameBox(world, box).anchorX!);
        expect(hasShownText(world, ROW_HEADER)).toBe(true);
        expect(hasShownText(world, ROW_TIP)).toBe(true);
        expect(findAddRowOf(world, "Cooldowns").reminderType.isShown).toBe(true);
        expect(findAddRowOf(world, "Debuffs").reminderType.isShown).toBe(false);
        toggleTable();
    });

    it("takes a spell's link, and refuses a spell not found and a name the spell has already", () => {
        const world = openProcs([]);
        addRow(world, "Nonsense", "");
        expect(world.notice()).toContain("No spell or item found for 'Nonsense'");
        const link = `|cff71d5ff|Hspell:${HAMMER.id}:0|h[${HAMMER.name}]|h|r`;
        addRow(world, link, "");
        expect(world.notice()).toContain("This spell has a row of that name already.");
        expect(readRows(world).own).toEqual([]);
        addRow(world, link, "execute");
        expect(readRows(world).own).toEqual([{ id: "own.1", spellId: HAMMER.id, name: "execute", ruleSets: [] }]);
        toggleTable();
    });
});

describe("the add row of the Procs tab with the proc rules off", () => {
    it("is as it was: no Name box, the proc added as before", () => {
        const world = createWorld(
            (state) => {
                playAs(state, PALADIN);
                learnSpell(state, HOLY_STRIKE);
            },
            { shouldUseProcRules: false },
        );
        world.advance(1);
        toggleTable();
        const { box, reminderType, add } = findAddRowOf(world, PROCS);
        expect(findNameBox(world, box).isShown).toBe(false);
        expect(reminderType.isShown).toBe(false);
        expect(hasShownText(world, "Add Spell by ID")).toBe(true);
        expect(hasShownText(world, ROW_TIP)).toBe(false);
        box.text = `${HOLY_STRIKE.id}`;
        click(add);
        expect(world.getSavedSettings()!.addedSpells).toEqual([{ id: HOLY_STRIKE.id, reminderType: "proc" }]);
        // Switched on there, the add row adds proc rows at once
        const holder = world.frames.find((frame) => frame.fontStrings.some((text) => text.text === "Use advanced proc rules (beta)"))!;
        click(
            world.frames.find((frame) => frame.parent === holder && frame.frameType === "CheckButton")!,
            true,
        );
        expect(findNameBox(world, findAddRowOf(world, PROCS).box).isShown).toBe(true);
        expect(hasShownText(world, ROW_HEADER)).toBe(true);
        toggleTable();
    });
});

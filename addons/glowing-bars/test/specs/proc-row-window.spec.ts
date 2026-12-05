// The rules window of a proc row, opened by its gear on the Procs tab: a rule set switched off and logged, deleted and put
// back, a built-in row back to the addon's, a row of the player's renamed (its look with it) and deleted, and the notes.
import { createWorld, describe, expect, it, learnSpell, PALADIN, playAs, type FakeFrame, type World } from "@wowkit/test-kit";
import { findGear, showTab, toggleTable } from "./table.helpers";

const HOLY_STRIKE = { id: 407676, name: "Holy Strike", rank: 1, icon: 135891, isHarmful: true };
const HAMMER = { id: 24275, name: "Hammer of Wrath", rank: 1, icon: 132326, isHarmful: true };
const HAMMER_ROW = "PALADIN.hammerOfWrath";
const MINE = "Holy Strike (mine)";
const USABLE = { conditions: [{ type: "usable" }] };
const INSTANT = { conditions: [{ type: "instant" }] };
const DEFAULTS = "Defaults";
const DELETE_ROW = "Delete row";
const UNDO = "Undo";

interface SavedRows {
    own: { id: string; name?: string; ruleSets: unknown[] }[];
    changed: Record<string, unknown>;
}

/** A paladin with Holy Strike and Hammer of Wrath, a row of the player's on Holy Strike, the Procs tab open. */
function openProcs(
    ownRows: unknown[] = [{ id: "own.1", spellId: HOLY_STRIKE.id, name: "mine", ruleSets: [USABLE, INSTANT] }],
    saved = {},
): World {
    const world = createWorld(
        (state) => {
            playAs(state, PALADIN);
            learnSpell(state, HOLY_STRIKE);
            learnSpell(state, HAMMER);
        },
        { shouldUseProcRules: true, procRows: { own: ownRows, changed: {}, deleted: {}, isConverted: true }, ...saved },
    );
    world.advance(1);
    toggleTable();
    showTab(world, "Procs");
    return world;
}

function openWindow(world: World, label: string): FakeFrame {
    const gear = findGear(world, label);
    gear.scripts.OnClick!(gear);
    return world.frames.find((frame) => frame.name === "GlowingBarsProcRow")!;
}

function readRows(world: World): SavedRows {
    return world.getSavedSettings()!.procRows as SavedRows;
}

/** The lines of the rule sets the window shows: what each says, its Enabled and Log, its note and bin. */
function listLines(world: World, window: FakeFrame): { words: string; enabled: FakeFrame; log: FakeFrame; note: string; bin: FakeFrame }[] {
    const lines = world.frames.filter(
        (frame) => frame.parent === window && frame.frameType === "Frame" && frame.isShown && frame.fontStrings.length === 2,
    );
    return lines.map((line) => {
        const [enabled, log] = world.frames.filter((frame) => frame.parent === line && frame.frameType === "CheckButton");
        const bin = world.frames.find((frame) => frame.parent === line && frame.frameType === "Button")!;
        return { words: line.fontStrings[0]!.text ?? "", enabled: enabled!, log: log!, note: line.fontStrings[1]!.text ?? "", bin };
    });
}

function findButton(world: World, window: FakeFrame, text: string): FakeFrame | undefined {
    return world.frames.find((frame) => frame.parent === window && frame.frameType === "Button" && frame.text === text && frame.isShown);
}

function click(button: FakeFrame, isChecked?: boolean): void {
    if (isChecked !== undefined) button.isChecked = isChecked;
    button.scripts.OnClick!(button);
}

/** Says yes to the window's question with this button. */
function answer(world: World, text: string): void {
    const box = world.frames.find((frame) => frame.name === "GlowingBarsProcRowQuestion")!;
    click(world.frames.find((frame) => frame.parent === box && frame.text === text)!);
}

function enterName(world: World, window: FakeFrame, name: string): void {
    const box = world.frames.find((frame) => frame.parent === window && frame.frameType === "EditBox")!;
    box.text = name;
    box.scripts.OnEditFocusLost!(box);
}

describe("the rules window of a built-in row", () => {
    it("switches a rule set off and logs it, the row then changed, and Defaults puts it back", () => {
        const world = openProcs();
        const window = openWindow(world, HAMMER.name);
        expect(listLines(world, window).map((line) => line.words)).toEqual(["Usable"]);
        expect(findButton(world, window, DEFAULTS)).toBeUndefined();
        expect(findButton(world, window, DELETE_ROW)).toBeUndefined();
        click(listLines(world, window)[0]!.enabled, false);
        click(listLines(world, window)[0]!.log, true);
        expect(readRows(world).changed[HAMMER_ROW]).toEqual([{ conditions: [{ type: "usable" }], isOff: true, isLogged: true }]);
        expect(findGear(world, HAMMER.name).alpha).toBe(1);
        click(findButton(world, window, DEFAULTS)!);
        answer(world, DEFAULTS);
        expect(readRows(world).changed).toEqual({});
        expect(findButton(world, window, DEFAULTS)).toBeUndefined();
        toggleTable();
    });

    it("keeps nothing for a row switched back as the addon made it", () => {
        const world = openProcs();
        const window = openWindow(world, HAMMER.name);
        click(listLines(world, window)[0]!.enabled, false);
        click(listLines(world, window)[0]!.enabled, true);
        expect(readRows(world).changed).toEqual({});
        toggleTable();
    });
});

describe("the rules window of a row of the player's", () => {
    it("deletes a rule set with its bin, and Undo puts it back where it was", () => {
        const world = openProcs();
        const window = openWindow(world, MINE);
        click(listLines(world, window)[0]!.bin);
        expect(readRows(world).own[0]!.ruleSets).toEqual([INSTANT]);
        click(findButton(world, window, UNDO)!);
        expect(readRows(world).own[0]!.ruleSets).toEqual([USABLE, INSTANT]);
        expect(findButton(world, window, UNDO)).toBeUndefined();
        toggleTable();
    });

    it("renames the row, its look going with it, and refuses a name another row of the spell has", () => {
        const world = openProcs(
            [
                { id: "own.1", spellId: HOLY_STRIKE.id, name: "mine", ruleSets: [USABLE] },
                { id: "own.2", spellId: HOLY_STRIKE.id, name: "other", ruleSets: [INSTANT] },
            ],
            { spellStyles: { "proc:Holy Strike (mine)": { glowPercent: 50 } } },
        );
        const window = openWindow(world, MINE);
        enterName(world, window, "yours");
        expect(readRows(world).own[0]!.name).toBe("yours");
        expect((world.getSavedSettings()!.spellStyles as Record<string, unknown>)["proc:Holy Strike (yours)"]).toEqual({ glowPercent: 50 });
        expect(window.fontStrings.some((text) => text.text === "Holy Strike (yours)")).toBe(true);
        enterName(world, window, "other");
        expect(readRows(world).own[0]!.name).toBe("yours");
        expect(world.chat[world.chat.length - 1]).toContain("has a row of that name already");
        toggleTable();
    });

    it("deletes the row once asked", () => {
        const world = openProcs();
        const window = openWindow(world, MINE);
        click(findButton(world, window, DELETE_ROW)!);
        expect(readRows(world).own.length).toBe(1);
        answer(world, DELETE_ROW);
        expect(readRows(world).own).toEqual([]);
        expect(window.isShown).toBe(false);
        toggleTable();
    });
});

describe("the notes of the rules window", () => {
    it("say what to know of each rule set", () => {
        const health = { type: "myHealth", value: 35 };
        const world = openProcs([
            {
                id: "own.1",
                spellId: HOLY_STRIKE.id,
                name: "mine",
                ruleSets: [
                    USABLE,
                    { conditions: [health] },
                    { conditions: [{ type: "buff", value: 20925 }] },
                    {
                        conditions: [
                            health,
                            { type: "myMana", value: 50 },
                            { type: "targetHealth", value: 20 },
                            { type: "myHealth", value: 30 },
                        ],
                    },
                ],
            },
        ]);
        const notes = listLines(world, openWindow(world, MINE)).map((line) => line.note);
        expect(notes).toEqual([
            "",
            "In combat: fade only",
            "CDM: |cff9d9d9dno CDM|r",
            "More than 3 in-combat conditions: can't work in combat",
        ]);
        toggleTable();
    });
});

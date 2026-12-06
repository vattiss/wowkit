// The rules window of a proc row, opened by its gear on the Procs tab: a rule set switched off and logged, deleted and put
// back, a built-in row back to the addon's, a row of the player's renamed (its look with it) and deleted
// (by the X of its Actions column), and the notes.
import { describe, expect, it, learnSpell, type FakeFrame } from "@wowkit/test-kit";
import { findAddRowOf, findGear, findLabelOnTab, toggleTable } from "./table.helpers";
import {
    answer,
    click,
    findButton,
    findEditor,
    HAMMER,
    HAMMER_ROW,
    HOLY_STRIKE,
    INSTANT,
    listLines,
    MINE,
    openProcs,
    openWindow,
    readRows,
    typeInto,
    USABLE,
} from "./proc-row-window.helpers";

const DEFAULTS = "Defaults";
const DELETE_ROW = "Delete row";
const UNDO = "Undo";

/** Takes the keyboard, as a click into the box does. */
function focus(box: FakeFrame): void {
    (box as FakeFrame & { SetFocus(): void }).SetFocus();
}

/** The X in the Actions column of the table's row of this label, while shown. */
function findRowX(world: ReturnType<typeof openProcs>, label: string): FakeFrame | undefined {
    const row = findLabelOnTab(world, label)?.parent;
    return world.frames.find((frame) => frame.parent === row && frame.frameType === "Button" && frame.text === "X" && frame.isShown);
}

/** The width the note of a rule set's line is given. */
function readNoteWidth(line: { frame: FakeFrame }): number {
    return line.frame.fontStrings[1]!.width;
}

function enterName(world: ReturnType<typeof openProcs>, window: ReturnType<typeof openWindow>, name: string): void {
    typeInto(
        world.frames.find((frame) => frame.parent === window && frame.frameType === "EditBox")!,
        name,
    );
}

describe("the rules window of a built-in row", () => {
    it("switches a rule set off and logs it, the row then changed, and Defaults puts it back", () => {
        const world = openProcs();
        const window = openWindow(world, HAMMER.name);
        expect(listLines(world, window).map((line) => line.words)).toEqual(["Usable"]);
        expect(findButton(world, window, DEFAULTS)).toBeUndefined();
        expect(findButton(world, window, DELETE_ROW)).toBeUndefined();
        // Logged by the player only: a built-in rule set comes with its Log off
        expect(listLines(world, window)[0]!.log.isChecked).toBe(false);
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

    it("offers no Undo after Defaults, which brought the deleted rule set back already", () => {
        const world = openProcs();
        const window = openWindow(world, HAMMER.name);
        click(listLines(world, window)[0]!.bin);
        click(findButton(world, window, DEFAULTS)!);
        answer(world, DEFAULTS);
        expect(findButton(world, window, UNDO)).toBeUndefined();
        expect(readRows(world).changed).toEqual({});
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

    it("closes the editor when a rule set is deleted or put back, the places of the others changing", () => {
        const free = { conditions: [{ type: "free" }] };
        const world = openProcs([{ id: "own.1", spellId: HOLY_STRIKE.id, name: "mine", ruleSets: [USABLE, INSTANT, free] }]);
        const window = openWindow(world, MINE);
        listLines(world, window)[2]!.frame.scripts.OnMouseUp!(listLines(world, window)[2]!.frame);
        click(listLines(world, window)[0]!.bin);
        expect(findEditor(world).isShown).toBe(false);
        listLines(world, window)[1]!.frame.scripts.OnMouseUp!(listLines(world, window)[1]!.frame);
        click(findButton(world, window, UNDO)!);
        expect(findEditor(world).isShown).toBe(false);
        expect(readRows(world).own[0]!.ruleSets).toEqual([USABLE, INSTANT, free]);
        toggleTable();
    });

    it("gives a name being typed to its row when another row's window is opened", () => {
        const world = openProcs([
            { id: "own.1", spellId: HOLY_STRIKE.id, name: "mine", ruleSets: [USABLE] },
            { id: "own.2", spellId: HOLY_STRIKE.id, name: "other", ruleSets: [INSTANT] },
        ]);
        const window = openWindow(world, MINE);
        const box = world.frames.find((frame) => frame.parent === window && frame.frameType === "EditBox")!;
        focus(box);
        box.text = "yours";
        openWindow(world, "Holy Strike (other)");
        expect(readRows(world).own.map((row) => row.name)).toEqual(["yours", "other"]);
        expect(box.text).toBe("other");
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

    it("keeps the spell's own switch, its cooldown's too, when a row is named or its name taken away", () => {
        const spellOff = { enabledSpells: { [`${HOLY_STRIKE.id}`]: false } };
        const readSwitches = (world: ReturnType<typeof openProcs>) => world.getSavedSettings()!.enabledSpells as Record<string, unknown>;
        const readNamed = (world: ReturnType<typeof openProcs>) =>
            Object.entries(readSwitches(world))
                .filter(([key]) => key.startsWith("group:") && key.endsWith(":mine"))
                .map(([, isOn]) => isOn);
        // Named: the row takes the switch's off with it, the spell keeps it
        const named = openProcs([{ id: "own.1", spellId: HOLY_STRIKE.id, ruleSets: [USABLE] }], spellOff);
        enterName(named, openWindow(named, HOLY_STRIKE.name), "mine");
        expect([readSwitches(named)[`${HOLY_STRIKE.id}`], readNamed(named)]).toEqual([false, [false]]);
        toggleTable();
        // Its name taken away: the row's switch, on, leaves the spell's off as it was
        const unnamed = openProcs(undefined, spellOff);
        enterName(unnamed, openWindow(unnamed, MINE), "");
        expect(readSwitches(unnamed)[`${HOLY_STRIKE.id}`]).toBe(false);
        toggleTable();
    });

    it("has no Delete row: the X of the row's Actions column deletes it once asked, and the window closes", () => {
        const world = openProcs();
        const window = openWindow(world, MINE);
        expect(findButton(world, window, DELETE_ROW)).toBeUndefined();
        expect(findRowX(world, HAMMER.name)).toBeUndefined();
        click(findRowX(world, MINE)!);
        expect(readRows(world).own.length).toBe(1);
        answer(world, DELETE_ROW, "GlowingBarsProcRowDelete");
        expect(readRows(world).own).toEqual([]);
        expect(window.isShown).toBe(false);
        expect(findLabelOnTab(world, MINE)).toBeUndefined();
        toggleTable();
    });
});

describe("a row of the player's deleted by the X", () => {
    it("leaves no Undo of its rule sets to a new row that takes its place", () => {
        const world = openProcs();
        const window = openWindow(world, MINE);
        click(listLines(world, window)[0]!.bin);
        expect(findButton(world, window, UNDO)).toBeDefined();
        click(findRowX(world, MINE)!);
        answer(world, DELETE_ROW, "GlowingBarsProcRowDelete");
        const { box, add } = findAddRowOf(world, "Procs");
        box.text = HOLY_STRIKE.name;
        click(add);
        expect(readRows(world).own.map((row) => row.id)).toEqual(["own.1"]);
        expect(window.isShown).toBe(true);
        expect(findButton(world, window, UNDO)).toBeUndefined();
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
        const lines = listLines(world, openWindow(world, MINE));
        const notes = lines.map((line) => line.note);
        // Two lines of this width hold the longest
        expect(readNoteWidth(lines[3]!)).toBeGreaterThan(199);
        expect(notes).toEqual([
            "",
            "In combat: fade only",
            "CDM: |cff9d9d9dno CDM|r",
            "More than 3 in-combat conditions: can't work in combat",
        ]);
        toggleTable();
    });

    it("offer Turn on where the Cooldown Manager needs full access to track the buff", () => {
        const shield = { id: 1297901, name: "Sacred Shield", rank: 1, icon: 1, isHelpful: true };
        const ownRows = [
            { id: "own.1", spellId: HOLY_STRIKE.id, name: "mine", ruleSets: [{ conditions: [{ type: "buff", value: shield.id }] }] },
        ];
        const world = openProcs(ownRows, { cooldownManagerAccess: "readOnly" }, (state) => {
            learnSpell(state, shield);
            state.buffCatalog.push({ spellId: shield.id, isHiddenByDefault: true });
        });
        const window = openWindow(world, MINE);
        expect(listLines(world, window)[0]!.note).toBe("CDM: |cffff8020by hand|r");
        const besideTurnOn = readNoteWidth(listLines(world, window)[0]!);
        click(listLines(world, window)[0]!.turnOn);
        expect(world.getSavedSettings()!.cooldownManagerAccess).toBe("full");
        expect(listLines(world, window)[0]!.note).toBe("CDM: |cffffd100/reload|r");
        expect(listLines(world, window)[0]!.turnOn.isShown).toBe(false);
        expect(readNoteWidth(listLines(world, window)[0]!)).toBeGreaterThan(besideTurnOn);
        toggleTable();
    });
});

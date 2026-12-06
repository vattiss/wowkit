// The helpers of the rules window and its editor: a paladin with a row of their own, the Procs tab open, the window opened
// by a row's gear, its rule sets' lines, its buttons and question, and the editor's condition lines.
import { createWorld, learnSpell, PALADIN, playAs, type ClientState, type FakeFrame, type World } from "@wowkit/test-kit";
import { findGear, showTab, toggleTable } from "./table.helpers";

export const HOLY_STRIKE = { id: 407676, name: "Holy Strike", rank: 1, icon: 135891, isHarmful: true };
export const HAMMER = { id: 24275, name: "Hammer of Wrath", rank: 1, icon: 132326, isHarmful: true };
export const HAMMER_ROW = "PALADIN.hammerOfWrath";
export const MINE = "Holy Strike (mine)";
export const USABLE = { conditions: [{ type: "usable" }] };
export const INSTANT = { conditions: [{ type: "instant" }] };

export interface SavedRows {
    own: { id: string; name?: string; ruleSets: unknown[] }[];
    changed: Record<string, unknown>;
}

/** A paladin with Holy Strike and Hammer of Wrath, a row of the player's on Holy Strike, the Procs tab open. */
export function openProcs(
    ownRows: unknown[] = [{ id: "own.1", spellId: HOLY_STRIKE.id, name: "mine", ruleSets: [USABLE, INSTANT] }],
    saved = {},
    setUp?: (state: ClientState) => void,
): World {
    const world = createWorld(
        (state) => {
            playAs(state, PALADIN);
            learnSpell(state, HOLY_STRIKE);
            learnSpell(state, HAMMER);
            setUp?.(state);
        },
        { shouldUseProcRules: true, procRows: { own: ownRows, changed: {}, deleted: {}, isConverted: true }, ...saved },
    );
    world.advance(1);
    toggleTable();
    showTab(world, "Procs");
    return world;
}

export function openWindow(world: World, label: string): FakeFrame {
    const gear = findGear(world, label);
    gear.scripts.OnClick!(gear);
    return world.frames.find((frame) => frame.name === "GlowingBarsProcRow")!;
}

export function readRows(world: World): SavedRows {
    return world.getSavedSettings()!.procRows as SavedRows;
}

/** The lines of the rule sets the window shows: what each says, its Enabled and Log, its note, Turn on and bin. */
export function listLines(
    world: World,
    window: FakeFrame,
): { frame: FakeFrame; words: string; enabled: FakeFrame; log: FakeFrame; note: string; turnOn: FakeFrame; bin: FakeFrame }[] {
    const lines = world.frames.filter(
        (frame) => frame.parent === window && frame.frameType === "Frame" && frame.isShown && frame.fontStrings.length === 2,
    );
    return lines.map((line) => {
        const [enabled, log] = world.frames.filter((frame) => frame.parent === line && frame.frameType === "CheckButton");
        const isButton = (frame: FakeFrame) => frame.parent === line && frame.frameType === "Button";
        const turnOn = world.frames.find((frame) => isButton(frame) && frame.template !== undefined)!;
        const bin = world.frames.find((frame) => isButton(frame) && frame.template === undefined)!;
        const note = line.fontStrings[1]!.text ?? "";
        return { frame: line, words: line.fontStrings[0]!.text ?? "", enabled: enabled!, log: log!, note, turnOn, bin };
    });
}

export function findButton(world: World, window: FakeFrame, text: string): FakeFrame | undefined {
    return world.frames.find((frame) => frame.parent === window && frame.frameType === "Button" && frame.text === text && frame.isShown);
}

export function click(button: FakeFrame, isChecked?: boolean): void {
    if (isChecked !== undefined) button.isChecked = isChecked;
    button.scripts.OnClick!(button);
}

/** Says yes to the window's question (or the one of this name) with this button. */
export function answer(world: World, text: string, name = "GlowingBarsProcRowQuestion"): void {
    const box = world.frames.find((frame) => frame.name === name)!;
    click(world.frames.find((frame) => frame.parent === box && frame.text === text)!);
}

/** Types into the box and lets go of it. */
export function typeInto(box: FakeFrame, text: string): void {
    box.text = text;
    box.scripts.OnEditFocusLost!(box);
}

export function findEditor(world: World): FakeFrame {
    return world.frames.find((frame) => frame.name === "GlowingBarsRuleSet")!;
}

/** A condition's line in the editor: its NOT, type, value, compare and bin, its ID and number boxes, and what is under it. */
export interface EditorLine {
    not: FakeFrame;
    type: FakeFrame;
    value: FakeFrame;
    compare: FakeFrame;
    bin: FakeFrame;
    idBox: FakeFrame;
    number: FakeFrame;
    meaning: string;
}

export function listEditorLines(world: World): EditorLine[] {
    const editor = findEditor(world);
    const lines = world.frames.filter(
        (frame) => frame.parent === editor && frame.frameType === "Frame" && frame.isShown && frame.fontStrings.length === 1,
    );
    return lines.map((line) => {
        const [not, type, value, compare] = world.frames.filter(
            (frame) => frame.parent === line && frame.template === "UIPanelButtonTemplate",
        );
        const bin = world.frames.find((frame) => frame.parent === line && frame.frameType === "Button" && frame.template === undefined)!;
        const [idBox, number] = world.frames.filter((frame) => frame.parent === line && frame.frameType === "EditBox");
        return {
            not: not!,
            type: type!,
            value: value!,
            compare: compare!,
            bin,
            idBox: idBox!,
            number: number!,
            meaning: line.fontStrings[0]!.text ?? "",
        };
    });
}

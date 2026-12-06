// The addon's windows open in front of the window clicked last: the rules window over the table of looks, the editor over
// the rules window, made just then or open already behind it.
import { describe, expect, it, type FakeFrame, type World } from "@wowkit/test-kit";
import { toggleTable } from "./table.helpers";
import { findEditor, HAMMER, listLines, MINE, openProcs, openWindow } from "./proc-row-window.helpers";

function findTable(world: World): FakeFrame {
    return world.frames.find((frame) => frame.name === "GlowingBarsLooks")!;
}

/** A click in a window: the game brings it in front (a toplevel frame). */
function clickIn(window: FakeFrame): void {
    (window as FakeFrame & { Raise(): void }).Raise();
}

function isInFront(front: FakeFrame, behind: FakeFrame): boolean {
    return (front.raisedAt ?? 0) > (behind.raisedAt ?? 0);
}

function editRuleSet(world: World, window: FakeFrame, index: number): void {
    clickIn(window);
    const line = listLines(world, window)[index]!.frame;
    line.scripts.OnMouseUp!(line);
}

describe("the windows over the table of looks", () => {
    it("open the rules window in front of the table, the first time and while it is open behind it", () => {
        const world = openProcs();
        const window = openWindow(world, MINE);
        expect(isInFront(window, findTable(world))).toBe(true);
        clickIn(findTable(world));
        openWindow(world, HAMMER.name);
        expect(isInFront(window, findTable(world))).toBe(true);
        toggleTable();
    });

    it("open the editor in front of the rules window, the first time and while it is open behind it", () => {
        const world = openProcs();
        const window = openWindow(world, MINE);
        editRuleSet(world, window, 0);
        expect(isInFront(findEditor(world), window)).toBe(true);
        editRuleSet(world, window, 1);
        expect(findEditor(world).isShown).toBe(true);
        expect(isInFront(findEditor(world), window)).toBe(true);
        toggleTable();
    });
});

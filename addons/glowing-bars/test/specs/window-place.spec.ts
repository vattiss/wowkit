// The table of looks and the settings window take turns, in one place.
import { createWorld, describe, expect, it, playAs, PRIEST, type FakeFrame, type World } from "@wowkit/test-kit";
import { toggleTable } from "./table.helpers";

function createPlayer(): World {
    const world = createWorld((state) => playAs(state, PRIEST));
    world.advance(1);
    return world;
}

function findShown(world: World, name: string): boolean {
    return world.findFrame((frame) => frame.name === name)?.isShown === true;
}

/** The player drags the window and lets it go with its middle this far right on the screen. */
function dragTo(window: FakeFrame, x: number): void {
    (window as unknown as { GetCenter: (this: void) => LuaMultiReturn<[number, number]> }).GetCenter = () => $multi(x, 400);
    window.scripts.OnDragStop!(window);
}

describe("the table and the settings window", () => {
    it("are never open together: the one that opens closes the other", () => {
        const world = createPlayer();
        toggleTable();
        expect(findShown(world, "GlowingBarsLooks")).toBe(true);
        world.openOptions();
        expect(findShown(world, "GlowingBarsOptions")).toBe(true);
        expect(findShown(world, "GlowingBarsLooks")).toBe(false);
        toggleTable();
        expect(findShown(world, "GlowingBarsLooks")).toBe(true);
        expect(findShown(world, "GlowingBarsOptions")).toBe(false);
    });

    it("open where the player last dragged either of them, the one open closing", () => {
        const world = createPlayer();
        toggleTable();
        const table = world.findFrame((frame) => frame.name === "GlowingBarsLooks")!;
        dragTo(table, 300);
        world.openOptions();
        const settings = world.findFrame((frame) => frame.name === "GlowingBarsOptions")!;
        expect(settings.anchorPoint).toBe("CENTER");
        expect(settings.anchorX).toBe(300);
        dragTo(settings, 900);
        toggleTable();
        expect(table.anchorX).toBe(900);
    });

    it("open the table where the settings window was dragged before the table was ever opened", () => {
        const world = createPlayer();
        world.openOptions();
        dragTo(
            world.findFrame((frame) => frame.name === "GlowingBarsOptions")!,
            700,
        );
        toggleTable();
        expect(world.findFrame((frame) => frame.name === "GlowingBarsLooks")!.anchorX).toBe(700);
    });

    it("open in the middle until one is dragged", () => {
        const world = createPlayer();
        toggleTable();
        world.openOptions();
        const settings = world.findFrame((frame) => frame.name === "GlowingBarsOptions")!;
        expect(settings.anchorPoint).toBe("CENTER");
        expect(settings.anchorX).toBe(0);
    });
});

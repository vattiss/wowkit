import { createWorld, describe, expect, it, playAs, PRIEST, type FakeFrame, type World } from "@wowkit/test-kit";
import { ARROW, createArcher } from "./low-stock.helpers";
import { findLabel, toggleTable, findAddRowOf, setUpWarrior, useAndRecoverRecklessness } from "./table.helpers";

const ROUGH_ARROW = "Rough Arrow";

describe("the Below column and the low stock in the table", () => {
    function findBoxes(world: World, label: string): FakeFrame[] {
        const row = findLabel(world, label)!.parent;
        return world.frames.filter((frame) => frame.parent === row && frame.frameType === "EditBox");
    }

    function enter(box: FakeFrame, text: string): void {
        box.text = text;
        box.scripts.OnEditFocusLost!(box);
    }

    function createOpenTable(): World {
        const world = createArcher(100);
        toggleTable();
        return world;
    }

    it("shows the item's ID in its row, not what its buttons are found by", () => {
        expect(findBoxes(createOpenTable(), ROUGH_ARROW)[1]!.text).toBe(`${ARROW}`);
    });

    it("adds an item by its ID as low stock", () => {
        const world = createWorld((state) => playAs(state, PRIEST));
        world.advance(1);
        toggleTable();
        const { box, reminderType, add } = findAddRowOf(world, "Consumables");
        const buttons = [reminderType, add];
        world.pickFromMenu(buttons[0]!, "Low stock");
        expect(buttons[0]!.text).toBe("Low stock");
        box.text = `${ARROW}`;
        buttons[1]!.scripts.OnClick!(buttons[1]!);
        expect(world.getSavedSettings()?.addedSpells).toEqual([{ id: ARROW, reminderType: "lowStock" }]);
    });

    it("removes the item of the row", () => {
        const world = createOpenTable();
        const row = findLabel(world, ROUGH_ARROW)!.parent;
        const remove = world.frames.filter((frame) => frame.parent === row && frame.template === "UIPanelButtonTemplate")[2]!;
        remove.scripts.OnClick!(remove);
        expect(world.getSavedSettings()?.addedSpells).toEqual([]);
    });

    it("sets the limit of the row", () => {
        const world = createOpenTable();
        const belowLimits = findBoxes(world, ROUGH_ARROW)[2]!;
        expect(belowLimits.text).toBe("20");
        enter(belowLimits, "200");
        world.advance(1);
        expect(world.getSavedSettings()?.belowLimits).toEqual({ [`lowStock:${ARROW}`]: 200 });
        expect(world.glowsOn(1)).toBe(1);
    });

    it("keeps the old number when the box is left empty", () => {
        const belowLimits = findBoxes(createOpenTable(), ROUGH_ARROW)[2]!;
        enter(belowLimits, "");
        expect(belowLimits.text).toBe("20");
    });

    it("sets the limit of the type on the type's row", () => {
        const world = createOpenTable();
        enter(findBoxes(world, "Low stock")[2]!, "200");
        world.advance(1);
        expect(world.getSavedSettings()?.stockBelow).toBe(200);
        expect(findBoxes(world, ROUGH_ARROW)[2]!.text).toBe("200");
    });

    it("uses the same column for a time instead of a stock limit on the ready cooldown type", () => {
        // The warrior of the table's tests: a ready cooldown, Recklessness
        const world = createWorld(setUpWarrior);
        world.advance(1);
        useAndRecoverRecklessness(world);
        toggleTable();
        const boxes = findBoxes(world, "Ready cooldown");
        const box = boxes[boxes.length - 1]!;
        expect(box.isShown).toBe(true);
        enter(box, "0.7s");
        expect(box.text).toBe("0.7s");
    });

    it("is no longer on the Settings page", () => {
        const world = createArcher(100);
        expect(findLabel(world, "Reagents")).toBeUndefined();
    });
});

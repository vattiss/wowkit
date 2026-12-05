// A spell with a default of its own (Shield Block: only in combat) follows what the player sets for its type all the same:
// no spell keeps a default hidden from the type's row. It then shows it is changed, and its Reset gives its own default
// back, until the type is changed again; then it follows the type once more.
import {
    createWorld,
    describe,
    expect,
    it,
    learnSpell,
    playAs,
    WARRIOR,
    type FakeFrame,
    type SpellDefinition,
    type World,
} from "@wowkit/test-kit";
import { findLabel, findRow, toggleTable } from "./table.helpers";

const OUT_OF_COMBAT = "Out of combat";
const ENEMY_TARGETED = "Enemy targeted";
const MISSING_BUFF = "Missing buff";

const SHIELD_BLOCK: SpellDefinition = { id: 2565, name: "Shield Block", rank: 1, icon: 132110, isHelpful: true, cooldownSeconds: 5 };
const WHEN_LABELS = ["Always", "In combat", OUT_OF_COMBAT, ENEMY_TARGETED, "Ally targeted", "Any targeted"];

/** A warrior with Shield Block added as a missing buff, the table open. */
function openTable(): World {
    const world = createWorld(
        (state) => {
            playAs(state, WARRIOR);
            learnSpell(state, SHIELD_BLOCK);
            state.bars[1] = SHIELD_BLOCK.id;
        },
        { addedSpells: [{ id: SHIELD_BLOCK.id, reminderType: "missingBuff" }] },
    );
    world.advance(1);
    toggleTable();
    return world;
}

/** The When button of the row with this label. */
function findWhenButton(world: World, label: string): FakeFrame {
    const row = findLabel(world, label)?.parent;
    if (row === undefined) throw new Error(`no row for ${label}`);
    return world.frames.find((frame) => frame.parent === row && frame.frameType === "Button" && WHEN_LABELS.includes(frame.text ?? ""))!;
}

describe("a spell with a default of its own, and its type changed", () => {
    it("has its own default, unchanged, until the type is changed", () => {
        const world = openTable();
        expect(findWhenButton(world, SHIELD_BLOCK.name).text).toBe("In combat");
        expect(findRow(world, SHIELD_BLOCK.name).reset.isShown).toBe(false);
        toggleTable();
    });

    it("follows the type, shows it is changed, and its Reset gives its own default back", () => {
        const world = openTable();
        world.pickFromMenu(findWhenButton(world, MISSING_BUFF), "Always");
        expect(findWhenButton(world, SHIELD_BLOCK.name).text).toBe("Always");
        const row = findRow(world, SHIELD_BLOCK.name);
        expect(row.reset.isShown).toBe(true);
        row.reset.scripts.OnClick!(row.reset);
        expect(findWhenButton(world, SHIELD_BLOCK.name).text).toBe("In combat");
        expect(findRow(world, SHIELD_BLOCK.name).reset.isShown).toBe(false);
        toggleTable();
    });

    it("follows the type again once the type is changed again after its Reset", () => {
        const world = openTable();
        world.pickFromMenu(findWhenButton(world, MISSING_BUFF), "Always");
        const row = findRow(world, SHIELD_BLOCK.name);
        row.reset.scripts.OnClick!(row.reset);
        world.pickFromMenu(findWhenButton(world, MISSING_BUFF), OUT_OF_COMBAT);
        expect(findWhenButton(world, SHIELD_BLOCK.name).text).toBe(OUT_OF_COMBAT);
        expect(findRow(world, SHIELD_BLOCK.name).reset.isShown).toBe(true);
        toggleTable();
    });

    it("keeps what the player chose for the spell itself when the type changes", () => {
        const world = openTable();
        world.pickFromMenu(findWhenButton(world, SHIELD_BLOCK.name), ENEMY_TARGETED);
        world.pickFromMenu(findWhenButton(world, MISSING_BUFF), OUT_OF_COMBAT);
        expect(findWhenButton(world, SHIELD_BLOCK.name).text).toBe(ENEMY_TARGETED);
        toggleTable();
    });

    it("has its own default again when the type is reset", () => {
        const world = openTable();
        world.pickFromMenu(findWhenButton(world, MISSING_BUFF), "Always");
        const typeRow = findRow(world, MISSING_BUFF);
        expect(typeRow.reset.isShown).toBe(true);
        typeRow.reset.scripts.OnClick!(typeRow.reset);
        expect(findWhenButton(world, SHIELD_BLOCK.name).text).toBe("In combat");
        expect(findRow(world, SHIELD_BLOCK.name).reset.isShown).toBe(false);
        toggleTable();
    });
});

describe("the line under the defaults about the spells their type's change took over", () => {
    /** The words of the line, or undefined while it is not shown. */
    const readNotice = (world: World) =>
        world.frames
            .filter((frame) => frame.isShown && frame.parent?.isShown === true)
            .flatMap((frame) => frame.fontStrings)
            .find((text) => text.isShown !== false && (text.text ?? "").includes("change of its type"))?.text;

    it("names the spell once its type's change takes its own default over, and goes once it is reset", () => {
        const world = openTable();
        expect(readNotice(world)).toBeUndefined();
        world.pickFromMenu(findWhenButton(world, MISSING_BUFF), "Always");
        expect(readNotice(world)).toContain("Shield Block follows the change of its type");
        const row = findRow(world, SHIELD_BLOCK.name);
        row.reset.scripts.OnClick!(row.reset);
        expect(readNotice(world)).toBeUndefined();
        toggleTable();
    });

    it("says nothing for a spell the player set by hand", () => {
        const world = openTable();
        world.pickFromMenu(findWhenButton(world, SHIELD_BLOCK.name), ENEMY_TARGETED);
        world.pickFromMenu(findWhenButton(world, MISSING_BUFF), "Always");
        expect(readNotice(world)).toBeUndefined();
        toggleTable();
    });
});

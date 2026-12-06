// A proc the player added by its ID on the Procs tab, with the proc rules on: a row of theirs lit while the game calls the
// spell usable, as it glowed before the rules; a rule of the player's on the spell decides instead. One added once the rows
// were saved has no row, and glows so too. Its X takes out both: the added spell and the row made of it.
import { createWorld, describe, expect, it, learnSpell, playAs, WARRIOR, type SpellDefinition, type World } from "@wowkit/test-kit";
import { click } from "./proc-row-window.helpers";
import { findLabelOnTab, showTab, toggleTable } from "./table.helpers";

const RECKLESSNESS: SpellDefinition = { id: 1719, name: "Recklessness", rank: 1, icon: 132109, isHelpful: true };
const ADDED = [{ id: RECKLESSNESS.id, reminderType: "proc" }];
/** The rows as saved before the proc was added: none of the player's. */
const SAVED_ROWS = { own: [], changed: {}, deleted: {}, isConverted: true };

/** A warrior with Recklessness added as a proc, on button 1. */
function createWarrior(saved: Record<string, unknown> = {}): World {
    const world = createWorld(
        (state) => {
            playAs(state, WARRIOR);
            learnSpell(state, RECKLESSNESS);
            state.bars[1] = RECKLESSNESS.id;
        },
        { shouldUseProcRules: true, addedSpells: ADDED, ...saved },
    );
    world.advance(1);
    return world;
}

/** Clicks the X of Recklessness's row on the Procs tab (the added spell's, the rules on or off). */
function clickX(world: World): void {
    toggleTable();
    showTab(world, "Procs");
    const row = findLabelOnTab(world, RECKLESSNESS.name)?.parent;
    click(world.frames.find((frame) => frame.parent === row && frame.frameType === "Button" && frame.text === "X" && frame.isShown)!);
}

const readSaved = (world: World) => world.getSavedSettings()! as { addedSpells: unknown[]; procRows: { own: unknown[] } };

describe("a proc added by its ID, with the proc rules on", () => {
    it("glows while the game calls it usable, and not while it doesn't", () => {
        const world = createWarrior();
        expect(world.glowsOn(1)).toBe(1);
        world.state.unusableSpells[RECKLESSNESS.id] = true;
        world.advance(1);
        expect(world.glowsOn(1)).toBe(0);
    });

    it("goes by the player's rule on it instead, usable or not", () => {
        const rule = { spellId: RECKLESSNESS.id, kind: "myRole", value: 1, result: "glow", priority: 1 };
        const world = createWarrior({ procRules: [rule] });
        expect(world.glowsOn(1)).toBe(0);
    });

    it("glows so too when added once the rows were saved, with no row of its own", () => {
        const world = createWarrior({ procRows: SAVED_ROWS });
        expect(readSaved(world).procRows.own).toEqual([]);
        expect(world.glowsOn(1)).toBe(1);
        world.state.unusableSpells[RECKLESSNESS.id] = true;
        world.advance(1);
        expect(world.glowsOn(1)).toBe(0);
    });
});

describe("the X of a proc added by its ID", () => {
    it("takes out the added spell and the row made of it, with the rules on: it glows no more", () => {
        const world = createWarrior();
        expect(readSaved(world).procRows.own.length).toBe(1);
        clickX(world);
        toggleTable();
        world.advance(1);
        expect([readSaved(world).addedSpells, readSaved(world).procRows.own]).toEqual([[], []]);
        expect(world.glowsOn(1)).toBe(0);
    });

    it("takes out the row made of it too, with the rules off: switched on, they light nothing", () => {
        const world = createWarrior({ shouldUseProcRules: false });
        expect(readSaved(world).procRows.own.length).toBe(1);
        clickX(world);
        toggleTable();
        expect([readSaved(world).addedSpells, readSaved(world).procRows.own]).toEqual([[], []]);
        expect(createWarrior({ ...world.getSavedSettings(), shouldUseProcRules: true }).glowsOn(1)).toBe(0);
    });
});

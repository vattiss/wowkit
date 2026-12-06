// The built-in rows on items (the proc rules, beta, #110): a mage's mana gems at low mana and everyone's Healthstones at low
// health. On from the start for a new character; for one with a config, off and offered on the Suggested card while the
// item is in the bags. The Procs tab lists a built-in item row only while its item is in the bags.
import { createWorld, describe, expect, it, MAGE, playAs, type ClientState, type FakeFrame, type World } from "@wowkit/test-kit";
import { findLabelOnTab, showTab, toggleTable } from "./table.helpers";

const MANA_RUBY = 8008;
const MANA_AGATE = 5514;
const HEALTHSTONE = 5509;
const RUBY_ROW = "MAGE.manaRuby";
const AGATE_ROW = "MAGE.manaAgate";
const HEALTHSTONE_ROW = "EVERYONE.healthstone5509";
const RUBY_OFFER = "Mana Ruby +";
const PROCS = "Procs";

interface Carried {
    hasHealthstone?: boolean;
}

/** A mage at 30% mana and 30% health, the Mana Ruby on button 1 and in the bags; the Healthstone on button 2 if carried. */
function setUpMage({ hasHealthstone = true }: Carried = {}): (state: ClientState) => void {
    return (state) => {
        playAs(state, MAGE);
        state.mana = { current: 300, max: 1000 };
        state.health = 30;
        state.itemNames[MANA_RUBY] = "Mana Ruby";
        state.itemNames[MANA_AGATE] = "Mana Agate";
        state.itemNames[HEALTHSTONE] = "Healthstone";
        state.barItems[1] = MANA_RUBY;
        state.bags[MANA_RUBY] = 1;
        state.barItems[2] = HEALTHSTONE;
        state.bags[HEALTHSTONE] = hasHealthstone ? 1 : 0;
    };
}

/** The mage with a config of an older build, the proc rules on. */
function openMage(carried: Carried = {}): World {
    const world = createWorld(setUpMage(carried), { shouldUseProcRules: true });
    world.advance(1);
    return world;
}

function readNewRows(world: World): Record<string, string | undefined> {
    return (world.getSavedSettings()!.procRows as { newRows?: Record<string, string> }).newRows ?? {};
}

function isOnScreen(frame: FakeFrame | undefined): boolean {
    for (let each = frame; each !== undefined; each = each.parent) if (!each.isShown) return false;
    return true;
}

function findShownButton(world: World, text: string): FakeFrame | undefined {
    return world.frames.find((frame) => frame.frameType === "Button" && frame.text === text && isOnScreen(frame));
}

function click(button: FakeFrame, isChecked?: boolean): void {
    if (isChecked !== undefined) button.isChecked = isChecked;
    button.scripts.OnClick!(button);
}

function openProcs(world: World): void {
    toggleTable();
    showTab(world, PROCS);
}

/** Is there a row of this label on the Procs tab (one with its switch)? */
function hasRow(world: World, label: string): boolean {
    const row = findLabelOnTab(world, label)?.parent;
    return row !== undefined && world.frames.some((frame) => frame.parent === row && frame.frameType === "CheckButton");
}

describe("the built-in rows on items", () => {
    it("light the mana gem and the Healthstone for a new character", () => {
        const world = createWorld(setUpMage(), undefined, { isNewCharacter: true });
        world.advance(1);
        expect([readNewRows(world)[RUBY_ROW], readNewRows(world)[HEALTHSTONE_ROW]]).toEqual(["done", "done"]);
        openProcs(world);
        const holder = world.frames.find((frame) => frame.fontStrings.some((text) => text.text === "Use advanced proc rules (beta)"))!;
        click(
            world.frames.find((frame) => frame.parent === holder && frame.frameType === "CheckButton")!,
            true,
        );
        toggleTable();
        world.advance(1);
        expect(world.glowAlphasOn(1)).toEqual([1]);
        expect(world.glowAlphasOn(2)).toEqual([1]);
    });

    it("come in off for a player with a config, an item's offered on the card only while it is in the bags", () => {
        const world = openMage({ hasHealthstone: false });
        expect([readNewRows(world)[RUBY_ROW], readNewRows(world)[HEALTHSTONE_ROW]]).toEqual(["offered", "offered"]);
        // Its own switch, by the item's ID (its name may not be known yet): not the item's Low stock one
        const switches = world.getSavedSettings()!.enabledSpells as Record<string, boolean | undefined>;
        expect([switches[`group:item:${MANA_RUBY}:low mana`], switches[String(1000000000 + MANA_RUBY)]]).toEqual([false, undefined]);
        expect(world.glowAlphasOn(1)).toEqual([]);
        openProcs(world);
        expect(findShownButton(world, "Mana Agate +")).toBeUndefined();
        expect(findShownButton(world, "Healthstone +")).toBeUndefined();
        click(findShownButton(world, RUBY_OFFER)!);
        expect(readNewRows(world)[RUBY_ROW]).toBe("done");
        expect(findShownButton(world, RUBY_OFFER)).toBeUndefined();
        toggleTable();
        world.advance(1);
        expect(world.glowAlphasOn(1)).toEqual([1]);
    });

    it("are all left off for good by Dismiss, those not on the card too", () => {
        const world = openMage({ hasHealthstone: false });
        openProcs(world);
        click(findShownButton(world, "Dismiss")!);
        expect([readNewRows(world)[RUBY_ROW], readNewRows(world)[AGATE_ROW], readNewRows(world)[HEALTHSTONE_ROW]]).toEqual([
            "done",
            "done",
            "done",
        ]);
        toggleTable();
    });

    it("glow by their own switches, the items' Low stock switched off", () => {
        const newRows = { [RUBY_ROW]: "done", [AGATE_ROW]: "done", [HEALTHSTONE_ROW]: "done" };
        const lowStock = { [String(1000000000 + MANA_RUBY)]: false, [String(1000000000 + HEALTHSTONE)]: false };
        const procRows = { own: [], changed: {}, deleted: {}, isConverted: true, newRows };
        const world = createWorld(setUpMage(), { shouldUseProcRules: true, procRows, enabledSpells: lowStock });
        world.advance(1);
        expect(world.glowAlphasOn(1)).toEqual([1]);
        expect(world.glowAlphasOn(2)).toEqual([1]);
    });

    it("are on the Procs tab only while their item is in the bags", () => {
        const world = openMage({ hasHealthstone: false });
        openProcs(world);
        expect(hasRow(world, "Mana Ruby (low mana)")).toBe(true);
        expect(hasRow(world, "Mana Agate (low mana)")).toBe(false);
        expect(hasRow(world, "Healthstone (low health)")).toBe(false);
        toggleTable();
    });
});

// The built-in rows new since a player's config was made (Evocation at low mana): on from the start for a new character,
// off and offered on the Procs tab's Suggested card for one with a config (an older build's, or an old string imported);
// and what a player whose own rules were converted is told: the one-time note, and the spells marked "Check this spell".
import {
    createWorld,
    describe,
    expect,
    it,
    learnSpell,
    MAGE,
    playAs,
    reloadWorld,
    type ClientState,
    type FakeFrame,
    type World,
} from "@wowkit/test-kit";
import { findGear, readGearTip, showTab, toggleTable } from "./table.helpers";
import { V4_8_MAGE_ADDED_PROCS } from "./old-export-mage.saved";
import { importIntoMine, makeString } from "./profile-share.helpers";
import { openProfilesWindow } from "./profiles.helpers";

const EVOCATION = { id: 12051, name: "Evocation", rank: 1, icon: 136075, isHelpful: true };
const FIRE_BLAST = { id: 2136, name: "Fire Blast", rank: 1, icon: 135807, isHarmful: true };
const HOT_STREAK = 48108;
const HEATING_UP = 48107;
const EVOCATION_ROW = "MAGE.evocation";
const FIRE_BLAST_ROW = "MAGE.fireBlast";
/** The named row's own switch: not the Evocation cooldown's ("12051"). */
const EVOCATION_SWITCH = "group:Evocation:low mana";
const OFFER = "Evocation +";
const FIRE_BLAST_OFFER = "Fire Blast +";
const DISMISS = "Dismiss";
const GOT_IT = "Got it";
const SUGGESTED = "Suggested for Mage:";
const CONVERTED = "Your rules were converted";
const CHECK_SPELL = "Check this spell";
const RESTORE = "Restore my old rules";
/** Fire Blast in range, but not with Hot Streak up: a No glow rule on a buff the game can hide in a fight. */
const OLD_RULES = {
    procRules: [
        { spellId: FIRE_BLAST.id, kind: "inRange", result: "glow", priority: 1 },
        { spellId: FIRE_BLAST.id, kind: "buff", value: HOT_STREAK, result: "noGlow", priority: 2 },
    ],
};

interface SavedRows {
    newRows?: Record<string, string>;
    checkSpells?: number[];
    isNoteDone?: boolean;
}

/** A mage at 10% mana, Evocation on button 1, Fire Blast learned. */
function setUpMage(state: ClientState): void {
    playAs(state, MAGE);
    learnSpell(state, EVOCATION);
    learnSpell(state, FIRE_BLAST);
    state.bars[1] = EVOCATION.id;
    state.mana = { current: 100, max: 1000 };
}

/** The mage with a config of an older build: these saved, the proc rules on. */
function openMage(saved: Record<string, unknown> = {}): World {
    const world = createWorld(setUpMage, { shouldUseProcRules: true, ...saved });
    world.advance(1);
    return world;
}

function openProcs(world: World): void {
    toggleTable();
    showTab(world, "Procs");
}

function readRows(world: World): SavedRows {
    return world.getSavedSettings()!.procRows as SavedRows;
}

/** Where the two new spell rows stand (the rows on items: proc-rows-built-in-items.spec.ts). */
function readSpellRows(world: World): Record<string, string | undefined> {
    const newRows = readRows(world).newRows ?? {};
    return { [EVOCATION_ROW]: newRows[EVOCATION_ROW], [FIRE_BLAST_ROW]: newRows[FIRE_BLAST_ROW] };
}

function readSwitches(world: World): Record<string, boolean | undefined> {
    return world.getSavedSettings()!.enabledSpells as Record<string, boolean | undefined>;
}

function isOnScreen(frame: FakeFrame | undefined): boolean {
    for (let each = frame; each !== undefined; each = each.parent) if (!each.isShown) return false;
    return true;
}

function findShownButton(world: World, text: string): FakeFrame | undefined {
    return world.frames.find((frame) => frame.frameType === "Button" && frame.text === text && isOnScreen(frame));
}

/** The shown text that starts with these words. */
function findShownText(world: World, words: string): string | undefined {
    for (const frame of world.frames) {
        if (!isOnScreen(frame)) continue;
        const found = frame.fontStrings.find((text) => text.isShown && text.text?.startsWith(words) === true);
        if (found !== undefined) return found.text;
    }
    return undefined;
}

function click(button: FakeFrame, isChecked?: boolean): void {
    if (isChecked !== undefined) button.isChecked = isChecked;
    button.scripts.OnClick!(button);
}

describe("a new built-in row (Evocation at low mana)", () => {
    it("comes in off for a mage with a config, the Evocation cooldown's switch untouched, and one click switches it on", () => {
        const world = openMage();
        expect(world.glowAlphasOn(1)).toEqual([]);
        expect(readSpellRows(world)).toEqual({ [EVOCATION_ROW]: "offered", [FIRE_BLAST_ROW]: "offered" });
        expect(readSwitches(world)[EVOCATION_SWITCH]).toBe(false);
        expect(readSwitches(world)[String(EVOCATION.id)]).toBeUndefined();
        openProcs(world);
        expect(findShownText(world, SUGGESTED)).toBe(SUGGESTED);
        click(findShownButton(world, OFFER)!);
        expect(readSpellRows(world)).toEqual({ [EVOCATION_ROW]: "done", [FIRE_BLAST_ROW]: "offered" });
        expect(readSwitches(world)[EVOCATION_SWITCH]).toBeUndefined();
        expect(findShownButton(world, OFFER)).toBeUndefined();
        expect(findShownButton(world, FIRE_BLAST_OFFER)).toBeDefined();
        world.advance(1);
        expect(world.glowAlphasOn(1)).toEqual([1]);
        toggleTable();
    });

    it("glows by its own switch, once taken: the Evocation cooldown's switched off doesn't darken it", () => {
        const newRows = { [EVOCATION_ROW]: "done", [FIRE_BLAST_ROW]: "done" };
        const world = openMage({
            procRows: { own: [], changed: {}, deleted: {}, isConverted: true, newRows },
            enabledSpells: { [String(EVOCATION.id)]: false },
        });
        expect(world.glowAlphasOn(1)).toEqual([1]);
    });

    it("stays off for good once dismissed", () => {
        const world = openMage();
        openProcs(world);
        click(findShownButton(world, DISMISS)!);
        expect(readSpellRows(world)).toEqual({ [EVOCATION_ROW]: "done", [FIRE_BLAST_ROW]: "done" });
        expect(readSwitches(world)[EVOCATION_SWITCH]).toBe(false);
        expect(findShownButton(world, OFFER)).toBeUndefined();
        toggleTable();
        const reloaded = reloadWorld(world);
        reloaded.advance(1);
        openProcs(reloaded);
        expect(findShownButton(reloaded, OFFER)).toBeUndefined();
        expect(reloaded.glowAlphasOn(1)).toEqual([]);
        toggleTable();
    });

    it("is on from the start for a new character, with no card", () => {
        const world = createWorld(setUpMage, undefined, { isNewCharacter: true });
        world.advance(1);
        expect(readSpellRows(world)).toEqual({ [EVOCATION_ROW]: "done", [FIRE_BLAST_ROW]: "done" });
        expect(readSwitches(world)[EVOCATION_SWITCH]).toBeUndefined();
        openProcs(world);
        const holder = world.frames.find((frame) => frame.fontStrings.some((text) => text.text === "Use advanced proc rules (beta)"))!;
        click(
            world.frames.find((frame) => frame.parent === holder && frame.frameType === "CheckButton")!,
            true,
        );
        expect(findShownButton(world, OFFER)).toBeUndefined();
        world.advance(1);
        expect(world.glowAlphasOn(1)).toEqual([1]);
        toggleTable();
    });

    it("comes in off from an old string a new character imports, as for a config", () => {
        const world = createWorld(setUpMage, undefined, { isNewCharacter: true });
        world.advance(1);
        openProfilesWindow(world);
        importIntoMine(world, makeString(V4_8_MAGE_ADDED_PROCS));
        const loaded = reloadWorld(world);
        loaded.advance(1);
        expect(readSpellRows(loaded)).toEqual({ [EVOCATION_ROW]: "offered", [FIRE_BLAST_ROW]: "offered" });
        expect(readSwitches(loaded)[EVOCATION_SWITCH]).toBe(false);
    });
});

describe("the new Fire Blast row, once taken", () => {
    it("lights Fire Blast with a target in range, until Heating Up is at 3 stacks", () => {
        const world = createWorld(
            (state) => {
                setUpMage(state);
                state.spells[FIRE_BLAST.id] = { ...FIRE_BLAST, maxRange: 20 };
                state.bars[2] = FIRE_BLAST.id;
                state.target = { name: "Training Dummy", level: 1, isEnemy: true, health: 100, yards: 10, debuffs: [], buffs: [] };
            },
            { shouldUseProcRules: true },
        );
        world.advance(1);
        openProcs(world);
        click(findShownButton(world, FIRE_BLAST_OFFER)!);
        toggleTable();
        world.advance(1);
        expect(world.glowAlphasOn(2)).toEqual([1]);
        const heatingUp = (stacks: number) => ({ name: "Heating Up", spellId: HEATING_UP, expirationTime: GetTime() + 10, stacks });
        world.state.auras.push(heatingUp(3));
        world.advance(1);
        expect(world.glowAlphasOn(2)).toEqual([]);
        world.state.auras[world.state.auras.length - 1] = heatingUp(2);
        world.advance(1);
        expect(world.glowAlphasOn(2)).toEqual([1]);
    });
});

describe("the note on the converted rules", () => {
    it("tells a player whose own rules were converted which spells to check, until Got it", () => {
        const world = openMage(OLD_RULES);
        expect(readRows(world).checkSpells).toEqual([FIRE_BLAST.id]);
        openProcs(world);
        expect(findShownText(world, CONVERTED)).toContain("Marked: Fire Blast.");
        click(findShownButton(world, GOT_IT)!);
        expect(readRows(world).isNoteDone).toBe(true);
        expect(findShownText(world, CONVERTED)).toBeUndefined();
        expect(findShownButton(world, GOT_IT)).toBeUndefined();
        toggleTable();
    });

    it("is not shown to a player with no rules of their own", () => {
        const world = openMage();
        openProcs(world);
        expect(findShownText(world, CONVERTED)).toBeUndefined();
        expect(readRows(world).checkSpells).toBeUndefined();
        toggleTable();
    });

    it("stays read, and the new rows looked at, when the old rules are made again", () => {
        const world = openMage(OLD_RULES);
        openProcs(world);
        click(findShownButton(world, GOT_IT)!);
        click(findShownButton(world, DISMISS)!);
        click(findShownButton(world, RESTORE)!);
        const box = world.frames.find((frame) => frame.name === "GlowingBarsRestoreRules")!;
        click(world.frames.find((frame) => frame.parent === box && frame.text === RESTORE)!);
        expect(readRows(world).isNoteDone).toBe(true);
        expect(readSpellRows(world)).toEqual({ [EVOCATION_ROW]: "done", [FIRE_BLAST_ROW]: "done" });
        expect(findShownText(world, CONVERTED)).toBeUndefined();
        expect(findShownButton(world, OFFER)).toBeUndefined();
        toggleTable();
    });
});

describe("a spell marked Check this spell", () => {
    it("shows the mark on its row's gear and says why, until its rules window is opened", () => {
        const world = openMage(OLD_RULES);
        openProcs(world);
        const gear = findGear(world, FIRE_BLAST.name);
        const alert = gear.textures.find((texture) => texture.file?.includes("UI-Dialog-Icon-AlertNew") === true)!;
        expect(alert.isShown).toBe(true);
        expect(readGearTip(world, FIRE_BLAST.name)).toContain(CHECK_SPELL);
        click(gear);
        expect(world.frames.find((frame) => frame.name === "GlowingBarsProcRow")?.isShown).toBe(true);
        expect(readRows(world).checkSpells).toBeUndefined();
        expect(alert.isShown).toBe(false);
        expect(readGearTip(world, FIRE_BLAST.name)).not.toContain(CHECK_SPELL);
        toggleTable();
    });
});

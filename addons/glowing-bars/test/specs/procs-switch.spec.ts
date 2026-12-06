// The switch of the proc rows over the Procs tab (beta) and its Restore my old rules; a named row switched off on the tab;
// the spells not learned yet offered there.
import {
    createWorld,
    describe,
    expect,
    it,
    learnSpell,
    MAGE,
    PALADIN,
    playAs,
    WARRIOR,
    type FakeFrame,
    type World,
} from "@wowkit/test-kit";
import { findLabelOnTab, findRow, showTab, toggleTable } from "./table.helpers";

const REVENGE = { id: 6572, name: "Revenge", rank: 1, icon: 132353, isHarmful: true, cooldownSeconds: 5 };
const HOLY_STRIKE = { id: 407676, name: "Holy Strike", rank: 1, icon: 135891, isHarmful: true };
const RESTORE = "Restore my old rules";
const USE_PROC_RULES = "Use advanced proc rules (beta)";

/** The frame that made a text with these words, on the screen. */
function findFrameOf(world: World, words: string): FakeFrame | undefined {
    const isShown = (frame: FakeFrame | undefined): boolean => frame === undefined || (frame.isShown && isShown(frame.parent));
    return world.frames.find((frame) => isShown(frame) && frame.fontStrings.some((text) => text.text === words));
}

function findShownButton(world: World, text: string): FakeFrame | undefined {
    const isShown = (frame: FakeFrame | undefined): boolean => frame === undefined || (frame.isShown && isShown(frame.parent));
    return world.frames.find((frame) => frame.frameType === "Button" && frame.text === text && isShown(frame));
}

function click(box: FakeFrame, isChecked?: boolean): void {
    if (isChecked !== undefined) box.isChecked = isChecked;
    box.scripts.OnClick!(box);
}

function openProcs(world: World): void {
    world.advance(1);
    toggleTable();
    showTab(world, "Procs");
}

describe("the switch of the proc rows on the Procs tab", () => {
    it("switches the engine on, and the Rules column comes", () => {
        const world = createWorld(
            (state) => {
                playAs(state, WARRIOR);
                learnSpell(state, REVENGE);
            },
            { shouldUseProcRules: false },
        );
        openProcs(world);
        const holder = findFrameOf(world, USE_PROC_RULES)!;
        click(
            world.frames.find((frame) => frame.parent === holder && frame.frameType === "CheckButton")!,
            true,
        );
        expect(world.getSavedSettings()!.shouldUseProcRules).toBe(true);
        expect(findLabelOnTab(world, "Rules")).toBeDefined();
        toggleTable();
    });
});

describe("Restore my old rules", () => {
    const OLD_RULE = { spellId: HOLY_STRIKE.id, kind: "usable", result: "glow", priority: 1 };
    /** The rows made from the old rules once, then changed: Holy Strike lit while instant, under a name. */
    const CHANGED_ROWS = {
        own: [{ id: "own.1", spellId: HOLY_STRIKE.id, name: "mine", ruleSets: [{ conditions: [{ type: "instant" }] }] }],
        changed: {},
        deleted: {},
        isConverted: true,
    };

    function createPaladin(saved: Record<string, unknown>): World {
        const world = createWorld(
            (state) => {
                playAs(state, PALADIN);
                learnSpell(state, HOLY_STRIKE);
            },
            { shouldUseProcRules: true, ...saved },
        );
        openProcs(world);
        return world;
    }

    it("makes the rows from the old rules again, once asked", () => {
        const world = createPaladin({ procRules: [OLD_RULE], procRows: CHANGED_ROWS });
        expect(findLabelOnTab(world, "Holy Strike (mine)")).toBeDefined();
        click(findShownButton(world, RESTORE)!);
        const box = world.frames.find((frame) => frame.name === "GlowingBarsRestoreRules")!;
        click(world.frames.find((frame) => frame.parent === box && frame.text === RESTORE)!);
        const own = (world.getSavedSettings()!.procRows as typeof CHANGED_ROWS).own;
        expect(own.length).toBe(1);
        expect([own[0]!.spellId, own[0]!.name ?? ""]).toEqual([HOLY_STRIKE.id, ""]);
        expect(own[0]!.ruleSets).toEqual([{ conditions: [{ type: "usable" }] }]);
        expect(findLabelOnTab(world, "Holy Strike (mine)")).toBeUndefined();
        expect(findLabelOnTab(world, HOLY_STRIKE.name)).toBeDefined();
        toggleTable();
    });

    it("is offered only with old rules to make them from", () => {
        expect(findShownButton(createPaladin({ procRows: CHANGED_ROWS }), RESTORE)).toBeUndefined();
        toggleTable();
        expect(findShownButton(createPaladin({ disabledProcRules: { "24275:usable": true } }), RESTORE)).toBeDefined();
        toggleTable();
    });
});

describe("the Procs tab with the proc rows", () => {
    it("switches a named row off: its rule sets light nothing, the others still do", () => {
        const world = createWorld(
            (state) => {
                playAs(state, WARRIOR);
                learnSpell(state, REVENGE);
                state.bars[1] = REVENGE.id;
                state.unusableSpells[REVENGE.id] = true;
                state.isInCombat = true;
            },
            {
                shouldUseProcRules: true,
                disabledProcRules: { "6572:afterDodge": true },
                procRules: [{ spellId: REVENGE.id, kind: "afterDodge", result: "glow", priority: 1, group: "dodge" }],
            },
        );
        openProcs(world);
        click(findRow(world, "Revenge (dodge)").enabled, false);
        expect((world.getSavedSettings()!.enabledSpells as Record<string, boolean>)["group:Revenge:dodge"]).toBe(false);
        world.fire("UNIT_COMBAT", "player", "DODGE", "", 0, 1);
        world.advance(0.5);
        expect(world.glowsOn(1)).toBe(0);
        world.fire("UNIT_COMBAT", "player", "BLOCK", "", 0, 1);
        world.advance(0.5);
        expect(world.glowsOn(1)).toBe(1);
        toggleTable();
    });

    it("offers the spells not learned yet, with no such spell on the tab too", () => {
        // A mage whose one proc, Arcane Missiles, is learned: no spell of the tab to show, the switch all the same
        const mage = createWorld((state) => {
            playAs(state, MAGE);
            learnSpell(state, { id: 5143, name: "Arcane Missiles", rank: 1, icon: 136096, isHarmful: true });
            state.bars[1] = 5143;
        });
        openProcs(mage);
        expect(findFrameOf(mage, "Show unlearned spells")).toBeDefined();
        toggleTable();
    });
});

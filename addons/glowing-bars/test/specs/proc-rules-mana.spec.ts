// The player's proc rules on their mana (beta, issue #104): only the game knows the mana, so the glow fades in below the
// percent, as a rule on the health does, with a row of its own. A class with no mana never has it.
import {
    createWorld,
    describe,
    expect,
    type FakeFrame,
    it,
    learnSpell,
    PALADIN,
    playAs,
    WARRIOR,
    type SpellDefinition,
    type World,
} from "@wowkit/test-kit";
import { findRow, showTab, toggleTable } from "./table.helpers";

const HOLY_LIGHT: SpellDefinition = { id: 635, name: "Holy Light", rank: 1, icon: 135920, isHelpful: true };
const HEROIC_STRIKE: SpellDefinition = { id: 78, name: "Heroic Strike", rank: 1, icon: 132282, maxRange: 5, isHarmful: true };

interface Caster {
    playerClass: typeof PALADIN;
    spell: SpellDefinition;
}

const PALADIN_CASTER: Caster = { playerClass: PALADIN, spell: HOLY_LIGHT };

/** A character with its spell on button 1 and this much of 1000 mana. */
function createCaster(caster: Caster, mana: number, saved: Record<string, unknown> = {}): World {
    const world = createWorld(
        (state) => {
            playAs(state, caster.playerClass);
            learnSpell(state, caster.spell);
            state.bars[1] = caster.spell.id;
            state.mana = { current: mana, max: 1000 };
        },
        { shouldUseProcRules: true, ...saved },
    );
    world.advance(1);
    return world;
}

function ruleOn(spellId: number, percent: number): Record<string, unknown> {
    return { procRules: [{ spellId, kind: "myMana", value: percent, result: "glow", priority: 1 }] };
}

function findFrameOf(world: World, words: string): FakeFrame | undefined {
    const isShown = (frame: FakeFrame | undefined): boolean => frame === undefined || (frame.isShown && isShown(frame.parent));
    return world.frames.find((frame) => isShown(frame) && frame.fontStrings.some((text) => text.text === words));
}

function listParts(world: World, frame: FakeFrame, frameType: string): FakeFrame[] {
    return world.frames.filter((other) => other.parent === frame && other.frameType === frameType);
}

describe("a rule of the player's on their mana", () => {
    it("lights its spell faded by the mana, shown below its percent", () => {
        expect(createCaster(PALADIN_CASTER, 100, ruleOn(HOLY_LIGHT.id, 20)).glowAlphasOn(1)).toEqual([1]);
        expect(createCaster(PALADIN_CASTER, 800, ruleOn(HOLY_LIGHT.id, 20)).glowAlphasOn(1)).toEqual([0]);
    });

    it("lights nothing while the rules are off", () => {
        expect(createCaster(PALADIN_CASTER, 100, { ...ruleOn(HOLY_LIGHT.id, 20), shouldUseProcRules: false }).glowAlphasOn(1)).toEqual([]);
    });

    it("never holds for a class with no mana, which the game may call 0%", () => {
        const warrior = { playerClass: WARRIOR, spell: HEROIC_STRIKE };
        expect(createCaster(warrior, 0, ruleOn(HEROIC_STRIKE.id, 20)).glowAlphasOn(1)).toEqual([]);
    });

    it("has a row of its own on the Procs tab", () => {
        const world = createCaster(PALADIN_CASTER, 100, ruleOn(HOLY_LIGHT.id, 20));
        toggleTable();
        showTab(world, "Procs");
        expect(findRow(world, "Holy Light (my mana below 20%)")).toBeDefined();
    });

    it("is added by the add row of the Proc rules tab with its percent", () => {
        const world = createCaster(PALADIN_CASTER, 100);
        toggleTable();
        showTab(world, "Proc rules");
        const addRow = findFrameOf(world, "Add a rule")!;
        const [spell, percent] = listParts(world, addRow, "EditBox");
        const [conditionButton, , addButton] = listParts(world, addRow, "Button");
        world.pickFromMenu(conditionButton!, "My mana below");
        spell!.text = String(HOLY_LIGHT.id);
        percent!.text = "20";
        addButton!.scripts.OnClick!(addButton!);
        expect(world.getSavedSettings()!.procRules).toEqual([
            { spellId: HOLY_LIGHT.id, kind: "myMana", value: 20, result: "glow", priority: 1 },
        ]);
        expect(findFrameOf(world, "My mana below 20%")).toBeDefined();
    });
});

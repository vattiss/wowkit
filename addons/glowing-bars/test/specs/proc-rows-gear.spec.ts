// The Rules column of the Procs tab while the proc rules are on: the gear of each proc row, whose tooltip lists the rule
// sets that light it; dim for a row as the addon made it, bright for the player's.
import {
    createWorld,
    describe,
    expect,
    it,
    learnSpell,
    PALADIN,
    playAs,
    type FakeFrame,
    type SpellDefinition,
    type World,
} from "@wowkit/test-kit";
import { findLabel, findLabelOnTab, showTab, toggleTable } from "./table.helpers";

const HOLY_LIGHT: SpellDefinition = { id: 635, name: "Holy Light", rank: 1, icon: 135920, isHelpful: true };
const HAMMER: SpellDefinition = { id: 24275, name: "Hammer of Wrath", rank: 1, icon: 132326, isHarmful: true };
const GLOWING_WHEN = "Glowing when:";
const RULES = "Rules";

/** A paladin with Holy Light and Hammer of Wrath, these settings, and the table open on the Procs tab. */
function openProcs(settings: Record<string, unknown>): World {
    const world = createWorld(
        (state) => {
            playAs(state, PALADIN);
            learnSpell(state, HOLY_LIGHT);
            learnSpell(state, HAMMER);
            state.bars[1] = HOLY_LIGHT.id;
            state.bars[2] = HAMMER.id;
        },
        { shouldUseProcRules: true, ...settings },
    );
    world.advance(1);
    toggleTable();
    showTab(world, "Procs");
    return world;
}

/** The gear of the row with this label: its button with a tooltip and no template. */
function findGear(world: World, label: string): FakeFrame {
    const row = findLabel(world, label)!.parent;
    return world.frames.find(
        (frame) =>
            frame.parent === row && frame.frameType === "Button" && frame.template === undefined && frame.scripts.OnEnter !== undefined,
    )!;
}

function readGearTip(world: World, label: string): string | undefined {
    const gear = findGear(world, label);
    gear.scripts.OnEnter!(gear);
    return world.findFrame((frame) => frame.name === "GameTooltip")?.text;
}

describe("the Rules column of the Procs tab", () => {
    it("is headed Rules while the proc rules are on, and not without them", () => {
        expect(findLabelOnTab(openProcs({}), RULES)).toBeDefined();
        toggleTable();
        expect(findLabelOnTab(openProcs({ shouldUseProcRules: false }), RULES)).toBeUndefined();
        toggleTable();
    });

    it("has a dim gear on a built-in row, its tooltip listing the rule sets", () => {
        const world = openProcs({});
        expect(findGear(world, HAMMER.name).alpha).toBe(0.45);
        expect(readGearTip(world, HAMMER.name)).toBe(`${GLOWING_WHEN}\nUsable`);
        toggleTable();
    });

    it("has a bright gear on the player's rows, a rule set switched off greyed in its tooltip", () => {
        const world = openProcs({
            procRules: [
                { spellId: HOLY_LIGHT.id, kind: "usable", result: "glow", priority: 1 },
                { spellId: HOLY_LIGHT.id, kind: "instant", result: "glow", priority: 1, isOff: true },
                { spellId: HOLY_LIGHT.id, kind: "myHealth", value: 35, result: "glow", priority: 1 },
            ],
        });
        expect(findGear(world, HOLY_LIGHT.name).alpha).toBe(1);
        expect(readGearTip(world, HOLY_LIGHT.name)).toBe(`${GLOWING_WHEN}\nUsable\n|cff808080Instant now (disabled)|r`);
        expect(readGearTip(world, `${HOLY_LIGHT.name} (my health below 35%)`)).toBe(`${GLOWING_WHEN}\nMy health below 35%`);
        toggleTable();
    });
});

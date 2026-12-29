// The message of a proc row lit by a buff's stacks (issue #127): there while the game tells the stacks, none while it hides
// them, for then only the glow itself knows if they fit. The row's Message says so in a tooltip.
import {
    createSecretNumber,
    createWorld,
    describe,
    expect,
    type FakeFrame,
    it,
    learnSpell,
    MAGE,
    playAs,
    type SpellDefinition,
    type World,
} from "@wowkit/test-kit";
import { findRow, showTab, toggleTable } from "./table.helpers";

const PYROBLAST: SpellDefinition = { id: 12505, name: "Pyroblast", rank: 1, icon: 135808, isHarmful: true };
const HEATING_UP: SpellDefinition = { id: 48107, name: "Heating Up", rank: 0, icon: 135827, isHelpful: true };
const ROW_NAME = "Pyroblast (hot)";
const STACKS = { type: "buffStacks", value: HEATING_UP.id, stacks: 3 };
const MY_HEALTH = { type: "myHealth", value: 35 };

/** A mage with Pyroblast on button 1, lit by a row of these conditions with its message on, at low health. */
function createMage(conditions: unknown[], isMessageOn = true, saved: Record<string, unknown> = {}): World {
    const world = createWorld(
        (state) => {
            playAs(state, MAGE);
            learnSpell(state, PYROBLAST);
            state.spells[HEATING_UP.id] = HEATING_UP;
            state.bars[1] = PYROBLAST.id;
            state.health = 20;
            if (saved.trackedBuffsIcons !== undefined) state.trackedBuffs.push({ spellId: PYROBLAST.id, isActive: true });
        },
        {
            shouldUseProcRules: true,
            isCooldownManagerSetUp: true,
            procRows: {
                own: [{ id: "own.1", spellId: PYROBLAST.id, name: "hot", ruleSets: [{ conditions }] }],
                changed: {},
                deleted: {},
                isConverted: true,
            },
            spellStyles: { [`proc:${ROW_NAME}`]: { isMessageOn, messageTextChoice: "name" } },
            ...saved,
        },
    );
    world.advance(1);
    return world;
}

/** A fight in which the buff's icon in the Cooldown Manager has these stacks. */
function fightWithStacks(world: World, applications: number): void {
    world.state.isInCombat = true;
    world.state.areAurasHidden = true;
    world.state.trackedBuffs.push({ spellId: HEATING_UP.id, isActive: true, applications });
    world.fire("PLAYER_REGEN_DISABLED");
    world.advance(1);
}

function findMessage(world: World): FakeFrame | undefined {
    return world.frames.find((frame) => frame.isShown && frame.fontStrings.some((text) => (text.text ?? "").includes(PYROBLAST.name)));
}

/** The glows beside the icons of the Cooldown Manager. */
function countIconGlows(world: World): number {
    return world.frames.filter(
        (frame) =>
            frame.parent?.parent === (UIParent as unknown as FakeFrame) &&
            frame.template === "ActionButtonSpellAlertTemplate" &&
            frame.isShown,
    ).length;
}

describe("the message of a proc row on a buff's stacks", () => {
    it("shows whole while the stacks can be read, and goes with them", () => {
        const world = createMage([STACKS]);
        expect(findMessage(world)).toBeUndefined();
        fightWithStacks(world, 3);
        expect(world.glowsOn(1)).toBe(1);
        expect(findMessage(world)?.alpha).toBe(1);
        world.state.trackedBuffs[0]!.applications = 2;
        world.advance(1);
        expect(findMessage(world)).toBeUndefined();
    });

    it("shows none with its Message off", () => {
        const world = createMage([STACKS], false);
        fightWithStacks(world, 3);
        expect(world.glowsOn(1)).toBe(1);
        expect(findMessage(world)).toBeUndefined();
    });

    it("shows none while the game hides the stacks: it would show at 1 and 2 too", () => {
        for (const stacks of [1, 3]) {
            const world = createMage([STACKS]);
            fightWithStacks(world, createSecretNumber(stacks));
            expect(findMessage(world)).toBeUndefined();
        }
    });

    it("fades by the health of a rule set whose stacks can be read, and shows none once both are hidden", () => {
        const world = createMage([MY_HEALTH, STACKS]);
        fightWithStacks(world, 3);
        expect(findMessage(world)?.alpha).toBe(1);
        world.state.health = 80;
        world.advance(1);
        expect(findMessage(world)?.alpha).toBe(0);
        world.state.health = 20;
        world.state.trackedBuffs[0]!.applications = createSecretNumber(3);
        world.advance(1);
        expect(findMessage(world)).toBeUndefined();
    });
});

describe("the Message of a proc's row in the table", () => {
    function readMessageTip(conditions: unknown[]): string | undefined {
        const world = createMage(conditions);
        toggleTable();
        showTab(world, "Procs");
        const { message } = findRow(world, ROW_NAME);
        if (message.scripts.OnEnter === undefined) return undefined;
        message.scripts.OnEnter(message);
        return world.findFrame((frame) => frame.name === "GameTooltip")?.text;
    }

    it("says that it can't show in a fight where the game may hide what the glow goes by", () => {
        expect(readMessageTip([STACKS])).toContain("the message can't show");
        expect(readMessageTip([MY_HEALTH, STACKS])).toContain("the message can't show");
    });

    it("has no tooltip where it always shows with the glow", () => {
        expect(readMessageTip([MY_HEALTH])).toBeUndefined();
        expect(readMessageTip([{ type: "usable" }])).toBeUndefined();
    });
});

describe("the message of a proc row whose spell is on no bar", () => {
    function createOffBars(isIconShown: boolean): World {
        const world = createMage(
            [STACKS],
            true,
            isIconShown ? { trackedBuffsIcons: "show", trackedBarsIcons: "show", styles: { proc: { glowOn: "icons" } } } : {},
        );
        world.state.bars[1] = undefined;
        world.fire("ACTIONBAR_SLOT_CHANGED", 1);
        fightWithStacks(world, 3);
        return world;
    }

    it("shows none while nothing glows", () => {
        const world = createOffBars(false);
        expect(countIconGlows(world)).toBe(0);
        expect(findMessage(world)).toBeUndefined();
    });

    it("shows with the glow on the spell's icon in the Cooldown Manager", () => {
        const world = createOffBars(true);
        expect(countIconGlows(world)).toBe(1);
        expect(findMessage(world)?.alpha).toBe(1);
    });
});

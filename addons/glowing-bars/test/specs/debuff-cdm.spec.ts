// The debuffs of the Debuffs tab by their icons in Blizzard's Cooldown Manager: the addon puts them in Tracked Buffs, and an
// icon that tracks one tells it in a fight too, where the casts can only guess (a Sunder the enemy parried): not on, its
// stacks as a plain number, or a secret one that a gate the game drives compares (lit below 5 for Sunder Armor).
import {
    createSecretNumber,
    createWorld,
    describe,
    expect,
    isShownThroughMasks,
    it,
    learnSpell,
    playAs,
    setMasksRefused,
    targetEnemy,
    WARRIOR,
    type FakeFrame,
    type SpellDefinition,
    type World,
} from "@wowkit/test-kit";
import { cast } from "./missing-debuff.helpers";

const SUNDER: SpellDefinition = { id: 7386, name: "Sunder Armor", rank: 1, icon: 132363, isHarmful: true, maxRange: 5 };
const DEMO_SHOUT: SpellDefinition = { id: 1160, name: "Demoralizing Shout", rank: 1, icon: 132366, isHarmful: true };
const TRACKED_BUFF = 2;

/** A warrior in a fight that hides the target's debuffs (or out of one, the layouts written then), Sunder on button 1 and the shout on 2, an enemy at 4 yards. */
function createWarrior(saved: Record<string, unknown> = {}, isInCombat = true): World {
    const world = createWorld(
        (state) => {
            playAs(state, WARRIOR);
            learnSpell(state, SUNDER);
            learnSpell(state, DEMO_SHOUT);
            state.bars[1] = SUNDER.id;
            state.bars[2] = DEMO_SHOUT.id;
            state.isInCombat = isInCombat;
            const secrecy = state.auraSecrecy;
            secrecy.isHiding = isInCombat;
            secrecy.hidesDebuffs = isInCombat;
            if (isInCombat) secrecy.hiddenSpells[SUNDER.id] = true;
            if (isInCombat) secrecy.hiddenSpells[DEMO_SHOUT.id] = true;
            secrecy.saysRestricted = isInCombat;
            targetEnemy(state, { yards: 4 });
            state.buffCatalog.push({ spellId: SUNDER.id, isHiddenByDefault: true });
            state.buffCatalog.push({ spellId: DEMO_SHOUT.id, isHiddenByDefault: true });
        },
        { shouldUseDebuffs: true, ...saved },
    );
    world.advance(6);
    return world;
}

/** The debuff's icon in Tracked Buffs: on the target with these stacks (a plain or a secret number), or not on. */
function showIcon(world: World, spell: SpellDefinition, stacks: number | undefined): void {
    const icons = world.state.trackedBuffs.filter((buff) => buff.spellId !== spell.id);
    icons.push({ spellId: spell.id, isActive: stacks !== undefined, unit: "target", applications: stacks ?? 0 });
    world.state.trackedBuffs = icons;
    world.advance(1);
}

/** Is a glow seen on the button: lit, and its art showing through any gate's mask? */
function isGlowSeen(world: World, button: number): boolean {
    const buttonFrame = (_G as unknown as Record<string, FakeFrame>)[`ActionButton${button}`];
    return world.frames.some(
        (frame) =>
            frame.parent === buttonFrame &&
            frame.isShown &&
            [frame.ProcStartFlipbook, frame.ProcLoopFlipbook].every((art) => art === undefined || isShownThroughMasks(art)),
    );
}

describe("a debuff by its icon in the Cooldown Manager", () => {
    it("is put in Tracked Buffs while the Debuffs tab is on", () => {
        const moved = (world: World) => {
            const saved = world.state.layoutData as {
                2?: { [spec: number]: number };
                3?: Record<number, Record<number, Record<number, Record<number, number[]>>>>;
            };
            const layout = saved?.[2]?.[1];
            return layout !== undefined ? (saved[3]?.[1]?.[layout]?.[2]?.[TRACKED_BUFF] ?? []) : [];
        };
        expect(moved(createWarrior({}, false)).includes(SUNDER.id)).toBe(true);
        expect(moved(createWarrior({ shouldUseDebuffs: false }, false)).includes(SUNDER.id)).toBe(false);
    });

    it("glows when the icon says it is not on, though the casts counted all 5 stacks (one was parried unseen)", () => {
        const world = createWarrior();
        for (let count = 1; count <= 5; count++) cast(world, SUNDER);
        showIcon(world, SUNDER, undefined);
        expect(isGlowSeen(world, 1)).toBe(true);
    });

    it("goes by the stacks the icon shows: 4 glows, 5 does not, whatever the casts counted", () => {
        const world = createWarrior();
        showIcon(world, SUNDER, 4);
        expect(isGlowSeen(world, 1)).toBe(true);
        showIcon(world, SUNDER, 5);
        expect(isGlowSeen(world, 1)).toBe(false);
    });

    it("is let through below 5 stacks when the game keeps the number secret", () => {
        const world = createWarrior();
        showIcon(world, SUNDER, createSecretNumber(4));
        expect(isGlowSeen(world, 1)).toBe(true);
        showIcon(world, SUNDER, createSecretNumber(5));
        expect(isGlowSeen(world, 1)).toBe(false);
        showIcon(world, SUNDER, createSecretNumber(2));
        expect(isGlowSeen(world, 1)).toBe(true);
    });

    it("stays dark where the glow's art will not take the gate's mask, its one gate made once", () => {
        const world = createWarrior();
        setMasksRefused(true);
        showIcon(world, SUNDER, createSecretNumber(4));
        world.advance(2);
        expect(isGlowSeen(world, 1)).toBe(false);
        expect(world.frames.filter((frame) => frame.frameType === "StatusBar").length).toBe(1);
    });

    it("of a debuff with no stacks, is dark while on, a secret number too, and glows once gone", () => {
        const world = createWarrior();
        showIcon(world, DEMO_SHOUT, createSecretNumber(1));
        expect(isGlowSeen(world, 2)).toBe(false);
        showIcon(world, DEMO_SHOUT, undefined);
        expect(isGlowSeen(world, 2)).toBe(true);
    });
});

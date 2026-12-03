// Two debuffs of a warrior's on the Debuffs tab: Demoralizing Shout, a shout around the player that the game gives no range
// for (it reaches the target wherever it stands), and Sunder Armor, which glows until the target has all its 5 stacks:
// read from its aura where the game shows it, counted from the casts in a fight that hides it (30 seconds each).
import {
    createWorld,
    describe,
    expect,
    it,
    learnSpell,
    playAs,
    targetEnemy,
    WARRIOR,
    type SpellDefinition,
    type World,
} from "@wowkit/test-kit";

const DEMO_SHOUT: SpellDefinition = { id: 1160, name: "Demoralizing Shout", rank: 1, icon: 132366, isHarmful: true };
const SUNDER: SpellDefinition = { id: 7386, name: "Sunder Armor", rank: 1, icon: 132363, isHarmful: true, maxRange: 5 };

/** A warrior with Demoralizing Shout on button 1 and Sunder Armor on 2, both added, an enemy at 4 yards targeted. */
function createWarrior(isFight: boolean): World {
    const world = createWorld(
        (state) => {
            playAs(state, WARRIOR);
            learnSpell(state, DEMO_SHOUT);
            learnSpell(state, SUNDER);
            state.bars[1] = DEMO_SHOUT.id;
            state.bars[2] = SUNDER.id;
            state.isInCombat = isFight;
            if (isFight) {
                // The game of a fight on Forever: the target's debuffs are kept from addon code
                const secrecy = state.auraSecrecy;
                secrecy.isHiding = true;
                secrecy.hidesDebuffs = true;
                secrecy.hiddenSpells[SUNDER.id] = true;
                secrecy.hiddenSpells[DEMO_SHOUT.id] = true;
                secrecy.saysRestricted = true;
            }
            targetEnemy(state, { yards: 4 });
        },
        {
            shouldUseDebuffs: true,
            addedSpells: [
                { id: DEMO_SHOUT.id, reminderType: "missingDebuff" },
                { id: SUNDER.id, reminderType: "missingDebuff" },
            ],
        },
    );
    world.advance(1);
    return world;
}

function cast(world: World, spell: SpellDefinition): void {
    world.fire("UNIT_SPELLCAST_SUCCEEDED", "player", `cast-${spell.id}-${GetTime()}`, spell.id);
    world.advance(0.5);
}

describe("Demoralizing Shout, a shout with no range of its own", () => {
    it("glows while the enemy lacks it, wherever the enemy stands", () => {
        const world = createWarrior(false);
        expect(world.glowsOn(1)).toBe(1);
        world.state.target!.yards = 40;
        world.advance(1);
        expect(world.glowsOn(1)).toBe(1);
    });

    it("goes out once the enemy has it", () => {
        const world = createWarrior(false);
        world.state.target!.debuffs = [world.makeAura(DEMO_SHOUT.name, DEMO_SHOUT.id, 30, "player")];
        world.advance(1);
        expect(world.glowsOn(1)).toBe(0);
    });
});

describe("Sunder Armor, which stacks to 5", () => {
    it("glows until the target has all 5 stacks, as its aura shows them", () => {
        const world = createWarrior(false);
        const cases: [stacks: number, glows: number][] = [
            [1, 1],
            [4, 1],
            [5, 0],
        ];
        for (const [stacks, want] of cases) {
            world.state.target!.debuffs = [{ ...world.makeAura(SUNDER.name, SUNDER.id, 30, "player"), stacks }];
            world.advance(1);
            expect(world.glowsOn(2)).toBe(want);
        }
    });

    it("counts its casts in a fight that hides the stacks: it glows until the fifth, and again once they run out", () => {
        const world = createWarrior(true);
        for (let count = 1; count <= 4; count++) {
            cast(world, SUNDER);
            expect(world.glowsOn(2)).toBe(1);
        }
        cast(world, SUNDER);
        expect(world.glowsOn(2)).toBe(0);
        world.advance(31);
        expect(world.glowsOn(2)).toBe(1);
    });

    it("counts another warrior's stacks where the game shows them, and keeps them into a fight", () => {
        const world = createWarrior(false);
        const sunder = (stacks: number): void => {
            world.state.target!.debuffs = [{ ...world.makeAura(SUNDER.name, SUNDER.id, 30, "raid1"), stacks }];
            world.advance(1);
        };
        sunder(3);
        expect(world.glowsOn(2)).toBe(1);
        sunder(5);
        expect(world.glowsOn(2)).toBe(0);
        world.state.isInCombat = true;
        world.state.target!.debuffs = [];
        world.advance(1);
        expect(world.glowsOn(2)).toBe(0);
    });

    it("still asks for the player's own debuff that does not stack, whoever else has put theirs on", () => {
        const world = createWarrior(false);
        world.state.target!.debuffs = [world.makeAura(DEMO_SHOUT.name, DEMO_SHOUT.id, 30, "raid1")];
        world.advance(1);
        expect(world.glowsOn(1)).toBe(1);
    });

    it("does not count a Sunder the target dodged, parried or was missed by, the game telling of it after the cast or before", () => {
        for (const [action, isBefore] of [
            ["PARRY", false],
            ["DODGE", true],
            ["MISS", false],
        ] as [string, boolean][]) {
            const world = createWarrior(true);
            for (let count = 1; count <= 4; count++) cast(world, SUNDER);
            if (isBefore) world.fire("UNIT_COMBAT", "target", action, "", 0, 1);
            world.fire("UNIT_SPELLCAST_SUCCEEDED", "player", `cast-avoided-${GetTime()}`, SUNDER.id);
            if (!isBefore) world.fire("UNIT_COMBAT", "target", action, "", 0, 1);
            world.advance(0.5);
            expect(`${action}: ${world.glowsOn(2)}`).toBe(`${action}: 1`);
            cast(world, SUNDER);
            expect(`${action}: ${world.glowsOn(2)}`).toBe(`${action}: 0`);
        }
    });

    it("counts a Sunder the target avoided another attack well apart from, and a shout whatever the target avoided", () => {
        const world = createWarrior(true);
        for (let count = 1; count <= 4; count++) cast(world, SUNDER);
        cast(world, SUNDER);
        world.fire("UNIT_COMBAT", "target", "PARRY", "", 0, 1);
        world.advance(0.5);
        expect(world.glowsOn(2)).toBe(0);
        world.fire("UNIT_SPELLCAST_SUCCEEDED", "player", `cast-shout-${GetTime()}`, DEMO_SHOUT.id);
        world.fire("UNIT_COMBAT", "target", "MISS", "", 0, 1);
        world.advance(0.5);
        expect(world.glowsOn(1)).toBe(0);
    });

    it("keeps each enemy's stacks apart", () => {
        const world = createWarrior(true);
        for (let count = 1; count <= 5; count++) cast(world, SUNDER);
        targetEnemy(world.state, { name: "Defias Pillager", yards: 4 });
        world.fire("PLAYER_TARGET_CHANGED");
        world.advance(1);
        expect(world.glowsOn(2)).toBe(1);
    });
});

// How long a debuff cast in a fight is taken to last, the game hiding it there: Forever's own lengths (Demoralizing Shout
// 45 seconds, not Classic's 30), by rank where they differ (Rend), lengthened by the player's talents (Improved Shadow
// Word: Pain, 3 seconds a rank, found by its name in the talent tree), and a length learned from the aura, forgotten at a
// talent change.
import {
    createWorld,
    describe,
    expect,
    it,
    learnSpell,
    playAs,
    PRIEST,
    targetEnemy,
    WARRIOR,
    type ClientState,
    type SpellDefinition,
    type World,
} from "@wowkit/test-kit";
import { cast } from "./missing-debuff.helpers";

const DEMO_SHOUT: SpellDefinition = { id: 1160, name: "Demoralizing Shout", rank: 1, icon: 132366, isHarmful: true };
const PAIN: SpellDefinition = { id: 589, name: "Shadow Word: Pain", rank: 1, icon: 136207, isHarmful: true, maxRange: 30 };
/** The talent, by its first rank's ID as the addon knows it, and its second, the one the tree names: found by their name. */
const IMPROVED_PAIN_1: SpellDefinition = { id: 15275, name: "Improved Shadow Word: Pain", rank: 1, icon: 136207 };
const IMPROVED_PAIN: SpellDefinition = { id: 15317, name: "Improved Shadow Word: Pain", rank: 2, icon: 136207 };

/** A fight on Forever: the target's debuffs are kept from addon code. */
function hideDebuffs(state: ClientState, spell: SpellDefinition): void {
    const secrecy = state.auraSecrecy;
    secrecy.isHiding = true;
    secrecy.hidesDebuffs = true;
    secrecy.hiddenSpells[spell.id] = true;
    secrecy.saysRestricted = true;
}

/** A character with the debuff on button 1, added, in a fight at an enemy 10 yards off; with what the test changes. */
function createFighter(spell: SpellDefinition, change: (state: ClientState) => void, saved: Record<string, unknown> = {}): World {
    const world = createWorld(
        (state) => {
            learnSpell(state, spell);
            state.bars[1] = spell.id;
            state.isInCombat = true;
            hideDebuffs(state, spell);
            targetEnemy(state, { yards: 10 });
            change(state);
        },
        { shouldUseDebuffs: true, addedSpells: [{ id: spell.id, reminderType: "missingDebuff" }], ...saved },
    );
    world.advance(1);
    return world;
}

/** Is the debuff cast now still taken to be on after these seconds (it glows again once it is not)? */
function isOnAfter(world: World, spell: SpellDefinition, seconds: number): boolean {
    cast(world, spell);
    world.advance(seconds - 0.5);
    return world.glowsOn(1) === 0;
}

describe("a debuff's length in a fight", () => {
    it("is Forever's own: Demoralizing Shout lasts 45 seconds", () => {
        const world = createFighter(DEMO_SHOUT, (state) => playAs(state, WARRIOR));
        expect(isOnAfter(world, DEMO_SHOUT, 44)).toBe(true);
        world.advance(2);
        expect(world.glowsOn(1)).toBe(1);
    });

    it("is the rank's own where the ranks differ: Rend 9 seconds at its first rank, 21 at its fifth", () => {
        for (const [rank, seconds] of [
            [1, 9],
            [5, 21],
        ] as [number, number][]) {
            const rend: SpellDefinition = { id: rank === 1 ? 772 : 11572, name: "Rend", rank, icon: 132155, isHarmful: true, maxRange: 5 };
            const world = createFighter(rend, (state) => {
                playAs(state, WARRIOR);
                state.target!.yards = 4;
                // The game knows every rank, the first too, by which the list names it
                state.spells[772] = { ...rend, id: 772, rank: 1 };
            });
            expect(`${rank}: ${tostring(isOnAfter(world, rend, seconds - 1))}`).toBe(`${rank}: true`);
            world.advance(2);
            expect(`${rank}: ${world.glowsOn(1)}`).toBe(`${rank}: 1`);
        }
    });

    it("is none for a Rend the enemy parried, as for any debuff aimed at it", () => {
        const rend: SpellDefinition = { id: 772, name: "Rend", rank: 1, icon: 132155, isHarmful: true, maxRange: 5 };
        const world = createFighter(rend, (state) => {
            playAs(state, WARRIOR);
            state.target!.yards = 4;
        });
        world.fire("UNIT_SPELLCAST_SUCCEEDED", "player", `cast-rend-${GetTime()}`, rend.id);
        world.fire("UNIT_COMBAT", "target", "PARRY", "", 0, 1);
        world.advance(1);
        expect(world.glowsOn(1)).toBe(1);
        cast(world, rend);
        expect(world.glowsOn(1)).toBe(0);
    });

    it("grows with the talent that lengthens it: Shadow Word: Pain 3 seconds a rank of Improved Shadow Word: Pain", () => {
        const withTalent = createFighter(PAIN, (state) => {
            playAs(state, PRIEST);
            state.spells[IMPROVED_PAIN_1.id] = IMPROVED_PAIN_1;
            state.spells[IMPROVED_PAIN.id] = IMPROVED_PAIN;
            state.talents = [{ spellId: IMPROVED_PAIN.id, rank: 2 }];
        });
        expect(isOnAfter(withTalent, PAIN, 23)).toBe(true);
        withTalent.advance(2);
        expect(withTalent.glowsOn(1)).toBe(1);
        const without = createFighter(PAIN, (state) => playAs(state, PRIEST));
        expect(isOnAfter(without, PAIN, 19)).toBe(false);
    });

    it("learned from the aura, is forgotten at a talent change, but not at the talent events of a login", () => {
        // Out of a fight the game shows the shout, here one of 20 seconds: its length is learned
        const world = createFighter(DEMO_SHOUT, (state) => {
            playAs(state, WARRIOR);
            state.isInCombat = false;
            state.auraSecrecy.isHiding = false;
            state.auraSecrecy.hidesDebuffs = false;
            state.auraSecrecy.hiddenSpells = {};
            state.auraSecrecy.saysRestricted = false;
        });
        world.state.target!.debuffs = [world.makeAura(DEMO_SHOUT.name, DEMO_SHOUT.id, 20, "player")];
        world.advance(1);
        world.state.target!.debuffs = [];
        world.state.isInCombat = true;
        hideDebuffs(world.state, DEMO_SHOUT);
        world.fire("PLAYER_ENTERING_WORLD");
        world.fire("PLAYER_TALENT_UPDATE");
        expect(isOnAfter(world, DEMO_SHOUT, 21)).toBe(false);
        world.advance(10);
        world.fire("PLAYER_TALENT_UPDATE");
        world.advance(1);
        expect(isOnAfter(world, DEMO_SHOUT, 30)).toBe(true);
    });
});

import { createWorld, describe, DRUID, expect, it, learnSpell, playAs, type SpellDefinition, type World } from "@wowkit/test-kit";

const MARK = "Mark of the Wild";
const RANK_1: SpellDefinition = { id: 1126, name: MARK, rank: 1, icon: 136078 };
const RANK_2: SpellDefinition = { id: 5232, name: MARK, rank: 2, icon: 136078 };

/** A druid who knows rank 2, with rank 1 on them, from `sourceUnit` (none: a player the game does not name). */
function createDruid(sourceUnit: string | undefined, saved?: Record<string, unknown>): World {
    const world = createWorld((state) => {
        playAs(state, DRUID);
        learnSpell(state, RANK_1);
        learnSpell(state, RANK_2);
    }, saved);
    world.state.auras.push(world.makeAura(RANK_1.name, RANK_1.id, 1800, sourceUnit));
    world.advance(2);
    return world;
}

function countNotes(world: World): number {
    return world.chat.filter((line) => line.includes("the highest you know")).length;
}

describe("a buff on the player at an older rank than the player knows", () => {
    it("is told once in the chat, and not again when it is put on again", () => {
        const world = createDruid("player");
        expect(
            world.chat.filter((line) =>
                line.includes("the Mark of the Wild buff on you is Rank 1. Cast Rank 2 instead, the highest you know."),
            ).length,
        ).toBe(1);
        world.advance(30);
        expect(countNotes(world)).toBe(1);
        // Cast again at the old rank: a new end
        world.state.auras = [world.makeAura(RANK_1.name, RANK_1.id, 1800, "player")];
        world.advance(2);
        expect(countNotes(world)).toBe(1);
        // Nor from another player, nor once it was gone
        world.state.auras = [];
        world.advance(2);
        world.state.auras = [world.makeAura(RANK_1.name, RANK_1.id, 1800, undefined)];
        world.advance(2);
        expect(countNotes(world)).toBe(1);
    });

    it("is told once more when a higher rank is learned", () => {
        const world = createDruid("player");
        const rank3: SpellDefinition = { id: 6756, name: MARK, rank: 3, icon: 136078 };
        learnSpell(world.state, rank3);
        world.fire("LEARNED_SPELL_IN_SKILL_LINE", rank3.id);
        world.advance(5);
        expect(world.chat.filter((line) => line.includes("is Rank 1. Cast Rank 3 instead")).length).toBe(1);
        expect(countNotes(world)).toBe(2);
    });

    it("says nothing with the Old rank reminder off, or with the spell's row on the Old ranks tab off", () => {
        for (const sourceUnit of ["player", undefined]) {
            expect(countNotes(createDruid(sourceUnit, { isOldRankEnabled: false }))).toBe(0);
            expect(countNotes(createDruid(sourceUnit, { enabledRanks: { [RANK_1.name]: false } }))).toBe(0);
            expect(countNotes(createDruid(sourceUnit, { enabledRanks: { Thorns: false } }))).toBe(1);
        }
    });

    it("is told of another player's while the line of the player's own is off", () => {
        const world = createDruid("player", { shouldNoteOwnOlderRankBuffs: false });
        world.state.auras = [world.makeAura(RANK_1.name, RANK_1.id, 1800, undefined)];
        world.advance(2);
        expect(countNotes(world)).toBe(1);
    });

    it("is told once for a buff without an end, also after a fight or once it was gone", () => {
        const world = createWorld((state) => {
            playAs(state, DRUID);
            learnSpell(state, RANK_1);
            learnSpell(state, RANK_2);
        });
        // No end, as an Aspect
        world.state.auras.push({ ...world.makeAura(RANK_1.name, RANK_1.id, 0, "player"), expirationTime: 0 });
        world.advance(2);
        expect(countNotes(world)).toBe(1);
        world.state.isInCombat = true;
        world.advance(5);
        world.state.isInCombat = false;
        world.advance(5);
        expect(countNotes(world)).toBe(1);
        world.state.auras = [];
        world.advance(2);
        world.state.auras.push({ ...world.makeAura(RANK_1.name, RANK_1.id, 0, "player"), expirationTime: 0 });
        world.advance(2);
        expect(countNotes(world)).toBe(1);
    });

    it("is told for a buff from another player too, in words of its own", () => {
        const world = createDruid(undefined);
        expect(world.chat.filter((line) => line.includes("from another player, is Rank 1. Cast your Rank 2 instead")).length).toBe(1);
    });

    it("says nothing, and breaks nothing, when the game keeps secret who cast it (issue #73, in a dungeon)", () => {
        const world = createWorld((state) => {
            playAs(state, DRUID);
            learnSpell(state, RANK_1);
            learnSpell(state, RANK_2);
            state.areUnitsSecret = true;
        });
        // A unit the game names, but not who it is: comparing its secret answer would raise an error
        world.state.auras.push(world.makeAura(RANK_1.name, RANK_1.id, 1800, "focustarget"));
        world.advance(2);
        expect(countNotes(world)).toBe(0);
    });

    it("says nothing for the newest rank", () => {
        const world = createWorld((state) => {
            playAs(state, DRUID);
            learnSpell(state, RANK_1);
            learnSpell(state, RANK_2);
        });
        world.state.auras.push(world.makeAura(RANK_2.name, RANK_2.id, 1800, "player"));
        world.advance(2);
        expect(countNotes(world)).toBe(0);
    });

    it("says nothing in a fight, and nothing when its switch is off", () => {
        const inFight = createWorld((state) => {
            playAs(state, DRUID);
            learnSpell(state, RANK_1);
            learnSpell(state, RANK_2);
            state.isInCombat = true;
        });
        inFight.state.auras.push(inFight.makeAura(RANK_1.name, RANK_1.id, 1800, "player"));
        inFight.advance(2);
        expect(countNotes(inFight)).toBe(0);
        expect(countNotes(createDruid("player", { shouldNoteOwnOlderRankBuffs: false }))).toBe(0);
        expect(countNotes(createDruid(undefined, { shouldNoteOthersOlderRankBuffs: false }))).toBe(0);
    });
});

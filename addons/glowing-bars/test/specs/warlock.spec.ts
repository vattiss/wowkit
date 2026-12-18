import { createWorld, describe, expect, it, learnSpell, playAs, type CharacterClass, type World } from "@wowkit/test-kit";

const WARLOCK: CharacterClass = { name: "Warlock", token: "WARLOCK", id: 9 };
const MAIN_HAND = 16;
/** The spell that makes a Firestone, and the Major Firestone with the spell that puts it on the weapon. */
const CREATE_FIRESTONE = { id: 6366, name: "Create Firestone", rank: 1, icon: 132386, isHelpful: true };
const MAJOR_FIRESTONE = { item: 13701, spell: 17949, name: "Major Firestone" };

/** A warlock with an empty weapon, Create Firestone on button 1 and a Major Firestone on button 2 (this many in the bags). */
function createWarlockWorld(stones: number): World {
    const world = createWorld((state) => {
        playAs(state, WARLOCK);
        learnSpell(state, CREATE_FIRESTONE);
        state.bars[1] = CREATE_FIRESTONE.id;
        state.spells[MAJOR_FIRESTONE.spell] = {
            id: MAJOR_FIRESTONE.spell,
            name: MAJOR_FIRESTONE.name,
            rank: 1,
            icon: 132386,
            isHelpful: true,
        };
        state.itemUseSpells[MAJOR_FIRESTONE.item] = MAJOR_FIRESTONE.spell;
        state.barItems[2] = MAJOR_FIRESTONE.item;
        state.bags[MAJOR_FIRESTONE.item] = stones;
        state.equippedItems[MAIN_HAND] = 1234;
    });
    world.advance(2);
    return world;
}

describe("a warlock with an empty weapon", () => {
    it("sees the stone glow while there is one in the bags", () => {
        const world = createWarlockWorld(1);
        expect(world.glowsOn(2)).toBe(1);
        expect(world.glowsOn(1)).toBe(0);
    });

    it("sees the spell that makes the stone glow once there is none", () => {
        const world = createWarlockWorld(0);
        expect(world.glowsOn(1)).toBe(1);
        expect(world.glowsOn(2)).toBe(0);
    });
});

describe("a warlock with an empty weapon, no stone and no Soul Shard", () => {
    it("sees nothing of the stone glow: it cannot be made", () => {
        const world = createWarlockWorld(0);
        world.state.unusableSpells[CREATE_FIRESTONE.id] = true;
        world.advance(2);
        expect(world.glowsOn(1)).toBe(0);
        expect(world.glowsOn(2)).toBe(0);
    });
});

describe("a warlock's two stones, each with its own Talent (issue #124)", () => {
    const CREATE_SPELLSTONE = { id: 2362, name: "Create Spellstone", rank: 1, icon: 134131, isHelpful: true };
    const AFFLICTION = [31, 5, 0];
    const DESTRUCTION = [0, 5, 31];
    const BY_TREE = {
        spellStyles: { "weaponBuff:Create Firestone": { talentTree: 3 }, "weaponBuff:Create Spellstone": { talentTree: 1 } },
    };

    /** No stone in the bags and an empty weapon: Create Firestone on button 1, Create Spellstone on button 2. */
    function createWarlock(talentPoints: number[], saved: Record<string, unknown>): World {
        const world = createWorld((state) => {
            playAs(state, WARLOCK);
            learnSpell(state, CREATE_FIRESTONE);
            learnSpell(state, CREATE_SPELLSTONE);
            state.bars[1] = CREATE_FIRESTONE.id;
            state.bars[2] = CREATE_SPELLSTONE.id;
            state.equippedItems[MAIN_HAND] = 1234;
            state.talentPoints = talentPoints;
            state.talentTreeNames = ["Affliction", "Demonology", "Destruction"];
        }, saved);
        world.advance(2);
        return world;
    }

    const glows = (world: World) => `${world.glowsOn(1)}${world.glowsOn(2)}`;

    it("glows the stone of the tree the player is in", () => {
        expect(glows(createWarlock(AFFLICTION, BY_TREE))).toBe("01");
        expect(glows(createWarlock(DESTRUCTION, BY_TREE))).toBe("10");
    });

    it("passes over the stone last put on when its Talent does not hold", () => {
        const lastFirestone = { ...BY_TREE, lastBuffs: { "weapon:main": CREATE_FIRESTONE.id } };
        expect(glows(createWarlock(AFFLICTION, lastFirestone))).toBe("01");
    });

    it("follows a change of talents", () => {
        const world = createWarlock(DESTRUCTION, BY_TREE);
        world.state.talentPoints = AFFLICTION;
        world.fire("CHARACTER_POINTS_CHANGED");
        world.advance(2);
        expect(glows(world)).toBe("01");
    });

    it("still glows one stone alone where both are for any tree", () => {
        expect(glows(createWarlock(AFFLICTION, {}))).toBe("10");
    });
});

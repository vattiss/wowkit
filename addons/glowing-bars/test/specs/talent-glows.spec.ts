// The Talent column for the glows that ask for it themselves, as for their When: the defensive at low health, the player's
// rules on the health, and Execute in Defensive Stance. Each glows only while its look's tree has the most points.
import {
    createWorld,
    describe,
    expect,
    it,
    learnSpell,
    PALADIN,
    playAs,
    targetEnemy,
    WARRIOR,
    type ClientState,
    type SpellDefinition,
} from "@wowkit/test-kit";

const BULWARK: SpellDefinition = { id: 1311015, name: "Templar's Bulwark", rank: 1, icon: 135880, isHelpful: true, cooldownSeconds: 120 };
const HOLY_LIGHT: SpellDefinition = { id: 635, name: "Holy Light", rank: 1, icon: 135920, isHelpful: true };
const EXECUTE: SpellDefinition = { id: 5308, name: "Execute", rank: 1, icon: 135358, maxRange: 5, isHarmful: true };
const DEFENSIVE_STANCE: SpellDefinition = { id: 71, name: "Defensive Stance", rank: 0, icon: 132341, isHelpful: true };
/** Every proc's look, and so these glows', asks for the third tree. */
const THIRD_TREE = { styles: { proc: { talentTree: 3 } } };
const IN_THIRD = [0, 5, 31];
const IN_FIRST = [31, 5, 0];

/** The opacities of the glows on button 1 in a world set up so, with these points. */
function readGlow(setUp: (state: ClientState) => void, talentPoints: number[], saved: Record<string, unknown>): number[] {
    const world = createWorld((state) => {
        setUp(state);
        state.talentPoints = talentPoints;
    }, saved);
    world.advance(1);
    return world.glowAlphasOn(1);
}

describe("the Talent column for the glows that ask for it themselves", () => {
    it("keeps the defensive at low health to its tree", () => {
        const setUp = (state: ClientState) => {
            playAs(state, PALADIN);
            learnSpell(state, BULWARK);
            state.bars[1] = BULWARK.id;
            state.health = 8;
            state.isInCombat = true;
        };
        expect(readGlow(setUp, IN_THIRD, THIRD_TREE)).toEqual([1]);
        expect(readGlow(setUp, IN_FIRST, THIRD_TREE)).toEqual([]);
    });

    it("keeps a rule of the player's on the health to its tree", () => {
        const rule = { spellId: HOLY_LIGHT.id, kind: "myHealth", value: 35, result: "glow", priority: 1, group: "my health below 35%" };
        const setUp = (state: ClientState) => {
            playAs(state, PALADIN);
            learnSpell(state, HOLY_LIGHT);
            state.bars[1] = HOLY_LIGHT.id;
            state.health = 30;
        };
        const saved = { shouldUseProcRules: true, procRules: [rule], ...THIRD_TREE };
        expect(readGlow(setUp, IN_THIRD, saved)).toEqual([1]);
        expect(readGlow(setUp, IN_FIRST, saved)).toEqual([]);
    });

    it("keeps Execute in Defensive Stance to its tree", () => {
        const setUp = (state: ClientState) => {
            playAs(state, WARRIOR);
            learnSpell(state, EXECUTE);
            state.spells[DEFENSIVE_STANCE.id] = DEFENSIVE_STANCE;
            state.bars[1] = EXECUTE.id;
            state.unusableSpells[EXECUTE.id] = true;
            state.stances = [2457, DEFENSIVE_STANCE.id];
            state.activeStance = DEFENSIVE_STANCE.id;
            state.isInCombat = true;
            targetEnemy(state, { health: 15 });
        };
        expect(readGlow(setUp, IN_THIRD, THIRD_TREE)).toEqual([1]);
        expect(readGlow(setUp, IN_FIRST, THIRD_TREE)).toEqual([]);
    });
});

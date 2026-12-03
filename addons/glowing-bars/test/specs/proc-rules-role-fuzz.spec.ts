// The proc rules on the player's group role and talent tree (beta), by fuzzing. Random sets of rules of Holy Strike (on
// the role, the tree, a buff, or its being usable, each to glow or to keep it dark, at random priorities) meet random
// changes of the role, the tree, the buff and the usability: after each the button glows as the rules say (the first
// number at which a rule holds decides, a Glow winning over a No glow of the same number).
// Each case is played from its seed: a failure names it, to be played again.
import {
    createRandom,
    createWorld,
    describe,
    expect,
    it,
    learnSpell,
    PALADIN,
    playAs,
    type Random,
    type SpellDefinition,
    type World,
} from "@wowkit/test-kit";

const HOLY_STRIKE: SpellDefinition = { id: 407676, name: "Holy Strike", rank: 1, icon: 135891, isHarmful: true };
const HOLY_SHIELD = { id: 20925, name: "Holy Shield" };
/** The roles the game answers, "NONE", and no answer at all ("unset"); the rules' values are 1 Tank, 2 Healer, 3 Damage. */
const ROLES = ["TANK", "HEALER", "DAMAGER", "NONE", "unset"] as const;
const ROLE_VALUES: { [role: string]: number } = { TANK: 1, HEALER: 2, DAMAGER: 3 };
const RULE_CASES = 40;
const RULE_STEPS = 20;

interface Rule {
    spellId: number;
    kind: "myRole" | "myTree" | "buff" | "usable";
    value?: number;
    result: "glow" | "noGlow";
    priority: number;
}

/** What the test knows of the paladin now. */
interface Truth {
    role: (typeof ROLES)[number];
    hasShield: boolean;
    isUsable: boolean;
    /** The tree with the most points (1 to 3), 0 with none spent. */
    tree: number;
}

function createRule(random: Random): Rule {
    const kind = random.pickOne(["myRole", "myRole", "myTree", "myTree", "buff", "usable"] as const);
    const value = kind === "myRole" || kind === "myTree" ? 1 + random.pickIndex(3) : kind === "buff" ? HOLY_SHIELD.id : undefined;
    return { spellId: HOLY_STRIKE.id, kind, value, result: random.isChance(0.6) ? "glow" : "noGlow", priority: 1 + random.pickIndex(3) };
}

function holds(rule: Rule, truth: Truth): boolean {
    if (rule.kind === "myRole") return ROLE_VALUES[truth.role] === rule.value;
    if (rule.kind === "myTree") return truth.tree === rule.value;
    return rule.kind === "buff" ? truth.hasShield : truth.isUsable;
}

/** Does Holy Strike glow by the rules: at the first number where a rule holds, does a Glow hold there? */
function isLitByRules(rules: Rule[], truth: Truth): boolean {
    const sorted = [...rules].sort((a, b) => a.priority - b.priority);
    for (const rule of sorted) {
        if (!holds(rule, truth)) continue;
        return sorted.some((other) => other.priority === rule.priority && other.result === "glow" && holds(other, truth));
    }
    return false;
}

function applyTruth(world: World, truth: Truth): void {
    world.state.groupRole = truth.role === "unset" ? undefined : truth.role;
    world.state.auras = truth.hasShield ? [world.makeAura(HOLY_SHIELD.name, HOLY_SHIELD.id, 600)] : [];
    world.state.unusableSpells[HOLY_STRIKE.id] = truth.isUsable ? undefined : true;
    // Most points in the tree of the truth, a few in another; none at all for 0
    world.state.talentPoints =
        truth.tree === 0 ? [] : [1, 2, 3].map((tree) => (tree === truth.tree ? 31 : tree === (truth.tree % 3) + 1 ? 5 : 0));
    world.fire("CHARACTER_POINTS_CHANGED");
    world.fire("UNIT_AURA", "player");
    world.fire("PLAYER_ROLES_ASSIGNED");
    world.advance(1);
}

function describeRules(rules: Rule[]): string {
    return rules.map((rule) => `${rule.priority}:${rule.kind}${rule.value ?? ""}=${rule.result}`).join(" ");
}

describe("the proc rules on the group role, by fuzzing", () => {
    it("light Holy Strike as its random rules say, whatever the role, the buff and the usability", () => {
        const wrong: string[] = [];
        for (let seed = 1; seed <= RULE_CASES && wrong.length < 5; seed++) {
            const random = createRandom(seed * 104729);
            const rules: Rule[] = [];
            for (let count = 1 + random.pickIndex(4); count > 0; count--) rules.push(createRule(random));
            const world = createWorld(
                (state) => {
                    playAs(state, PALADIN);
                    learnSpell(state, HOLY_STRIKE);
                    state.spells[HOLY_SHIELD.id] = { ...HOLY_SHIELD, rank: 1, icon: 135880 };
                    state.bars[1] = HOLY_STRIKE.id;
                },
                { shouldUseProcRules: true, procRules: rules },
            );
            for (let step = 0; step < RULE_STEPS && wrong.length < 5; step++) {
                const truth: Truth = {
                    role: random.pickOne(ROLES),
                    hasShield: random.isChance(0.5),
                    isUsable: random.isChance(0.8),
                    tree: random.pickIndex(4),
                };
                applyTruth(world, truth);
                const want = isLitByRules(rules, truth) ? 1 : 0;
                if (world.glowsOn(1) !== want) {
                    const state = `${truth.role} tree=${truth.tree} shield=${tostring(truth.hasShield)} usable=${tostring(truth.isUsable)}`;
                    wrong.push(`#${seed} step ${step}: [${describeRules(rules)}] ${state} -> ${world.glowsOn(1)}, want ${want}`);
                }
            }
        }
        expect(`${wrong.length} wrong: ${wrong.join(" | ")}`).toBe("0 wrong: ");
    });
});

// The proc rules on the player's group role and talent tree (beta), by fuzzing. Random sets of rules of Holy Strike (on
// the role, the tree, a buff, or its being usable, each to glow or to keep it dark, at random priorities) meet random
// changes of the role, the tree, the buff and the usability: after each the button glows as the rules say (the first
// number at which a rule holds decides, a Glow winning over a No glow of the same number). Then the paladin's built-in Righteous Fury rules, through fights that hide
// the auras: where the truth can be told, it glows for a tank without the buff; it never glows while the buff is up.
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
const RIGHTEOUS_FURY: SpellDefinition = { id: 25780, name: "Righteous Fury", rank: 1, icon: 135962, isHelpful: true };
/** The roles the game answers, "NONE", and no answer at all ("unset"); the rules' values are 1 Tank, 2 Healer, 3 Damage. */
const ROLES = ["TANK", "HEALER", "DAMAGER", "NONE", "unset"] as const;
const ROLE_VALUES: { [role: string]: number } = { TANK: 1, HEALER: 2, DAMAGER: 3 };
/**
 * An aura of another kind the paladin always has, never hidden: in a fight an empty list is taken for one the client hides,
 * and a player seldom has no aura at all.
 */
const OTHER_AURA = { name: "Other Aura", spellId: 99001, expirationTime: 1e9 };
const RULE_CASES = 40;
const RULE_STEPS = 20;
const FURY_CASES = 25;
const FURY_STEPS = 30;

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

/** What the test knows of the paladin with Righteous Fury: the role, the buff, the fight, and what the addon could see. */
interface FuryTruth {
    role: (typeof ROLES)[number];
    hasFury: boolean;
    isInCombat: boolean;
    areAurasHidden: boolean;
    /** Has the buff been off since before the auras were last hidden (or all along, while they show)? Then the addon knows it. */
    isKnownOff: boolean;
}

function changeRole(world: World, truth: FuryTruth, random: Random): string {
    truth.role = random.pickOne(ROLES);
    world.state.groupRole = truth.role === "unset" ? undefined : truth.role;
    world.fire("PLAYER_ROLES_ASSIGNED");
    return `role ${truth.role}`;
}

function toggleFury(world: World, truth: FuryTruth): string {
    truth.hasFury = !truth.hasFury;
    if (truth.hasFury) truth.isKnownOff = false;
    else if (!truth.areAurasHidden) truth.isKnownOff = true;
    world.state.auras = [{ ...OTHER_AURA }];
    if (truth.hasFury) {
        world.state.auras.push(world.makeAura(RIGHTEOUS_FURY.name, RIGHTEOUS_FURY.id, 1800, "player"));
        // It comes from the paladin's cast, which the addon hears even while the game hides the aura
        world.fire("UNIT_SPELLCAST_SUCCEEDED", "player", `cast-${RIGHTEOUS_FURY.id}`, RIGHTEOUS_FURY.id);
    }
    world.fire("UNIT_AURA", "player");
    return truth.hasFury ? "fury on" : "fury off";
}

/** A fight begins or ends, or (in one) the game starts or stops hiding the auras. */
function changeFight(world: World, truth: FuryTruth, isHiding: boolean): string {
    if (isHiding && truth.isInCombat) truth.areAurasHidden = !truth.areAurasHidden;
    else if (!isHiding) {
        truth.isInCombat = !truth.isInCombat;
        world.state.isInCombat = truth.isInCombat;
        world.fire(truth.isInCombat ? "PLAYER_REGEN_DISABLED" : "PLAYER_REGEN_ENABLED");
        // The game hides the auras in a fight only
        if (!truth.isInCombat) truth.areAurasHidden = false;
    }
    world.state.areAurasHidden = truth.areAurasHidden;
    if (!truth.areAurasHidden) truth.isKnownOff = !truth.hasFury;
    return `${truth.isInCombat ? "fight" : "peace"}${truth.areAurasHidden ? " hidden" : ""}`;
}

function changeFury(world: World, truth: FuryTruth, random: Random): string {
    const kind = random.pickIndex(5);
    if (kind === 0) return changeRole(world, truth, random);
    if (kind === 1) return toggleFury(world, truth);
    return changeFight(world, truth, kind === 3);
}

describe("the paladin's built-in Righteous Fury rules, by fuzzing", () => {
    it("glow for a tank without the buff where it can be told, and never while the buff is up", () => {
        const wrong: string[] = [];
        for (let seed = 1; seed <= FURY_CASES && wrong.length < 5; seed++) {
            const random = createRandom(seed * 7919);
            const world = createWorld(
                (state) => {
                    playAs(state, PALADIN);
                    learnSpell(state, RIGHTEOUS_FURY);
                    state.bars[1] = RIGHTEOUS_FURY.id;
                    state.auras.push({ ...OTHER_AURA });
                },
                { shouldUseProcRules: true },
            );
            const truth: FuryTruth = { role: "unset", hasFury: false, isInCombat: false, areAurasHidden: false, isKnownOff: true };
            const steps: string[] = [];
            for (let step = 0; step < FURY_STEPS && wrong.length < 5; step++) {
                steps.push(changeFury(world, truth, random));
                world.advance(1);
                const glows = world.glowsOn(1);
                const isTank = truth.role === "TANK";
                // Up, the buff never lets it glow; off where the addon knows it, a tank's glows and no other's
                const want = truth.hasFury ? 0 : truth.isKnownOff ? (isTank ? 1 : 0) : glows;
                if (!isTank && glows !== 0) wrong.push(`#${seed}: ${steps.join(", ")} -> lit, not a tank`);
                else if (glows !== want) wrong.push(`#${seed}: ${steps.join(", ")} -> ${glows}, want ${want}`);
            }
        }
        expect(`${wrong.length} wrong: ${wrong.join(" | ")}`).toBe("0 wrong: ");
    });
});

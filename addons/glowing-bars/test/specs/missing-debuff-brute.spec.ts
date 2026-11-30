// The Debuffs tab (beta), by brute force: a hunter's Serpent Sting (15 seconds) and Hunter's Mark (2 minutes) through
// random target changes among a few enemies, casts, deaths, range, spells out of mana, fights that hide the target's
// debuffs and peace that shows them, and time. A model knows each enemy's debuffs; after each step each button glows
// exactly when a living enemy is targeted, the spell is in range and usable, and that enemy lacks the hunter's debuff.
// Each case is played from its seed: a failure names it, to be played again.
import {
    createRandom,
    createWorld,
    describe,
    expect,
    HUNTER,
    it,
    learnSpell,
    playAs,
    targetEnemy,
    type ClientState,
    type FakeAura,
    type Random,
    type World,
} from "@wowkit/test-kit";
import { ADDED, hideDebuffs, HUNTERS_MARK, SERPENT_STING } from "./missing-debuff.helpers";

const SPELLS = [
    { spell: SERPENT_STING, button: 1, seconds: 15 },
    { spell: HUNTERS_MARK, button: 2, seconds: 120 },
];
const SEEDS = 24;
const STEPS = 40;
/** A debuff that ends this close to a check may be seen either way: the ticks come a little apart. */
const EDGE = 1.5;

/** One enemy: alive or not, and when each of the hunter's debuffs on it ends (by spell ID). */
interface Enemy {
    name: string;
    isDead: boolean;
    endsAt: { [spellId: number]: number | undefined };
}

interface Truth {
    enemies: Enemy[];
    target: Enemy | undefined;
    yards: number;
    isInCombat: boolean;
    unusable: { [spellId: number]: boolean | undefined };
    nextEnemy: number;
}

function showDebuffs(state: ClientState): void {
    const secrecy = state.auraSecrecy;
    secrecy.isHiding = false;
    secrecy.hidesDebuffs = false;
    secrecy.hiddenSpells = {};
    secrecy.saysRestricted = false;
    secrecy.saysSecretOthers = false;
}

/** The target in the game as the truth has it: its debuffs (hidden in a fight), range and life. */
function applyTarget(world: World, truth: Truth): void {
    const enemy = truth.target;
    if (enemy === undefined) {
        world.state.target = undefined;
        return;
    }
    const debuffs: FakeAura[] = [];
    for (const { spell, seconds } of SPELLS) {
        const endsAt = enemy.endsAt[spell.id];
        if (endsAt !== undefined && endsAt > GetTime() && !enemy.isDead) {
            debuffs.push({ name: spell.name, spellId: spell.id, expirationTime: endsAt, duration: seconds, sourceUnit: "player" });
        }
    }
    targetEnemy(world.state, { name: enemy.name, yards: truth.yards, isDead: enemy.isDead, debuffs });
}

function pickTarget(truth: Truth, random: Random): string {
    const living = truth.enemies.filter((enemy) => !enemy.isDead);
    if (living.length < 3) {
        living.push({ name: `Enemy ${truth.nextEnemy}`, isDead: false, endsAt: {} });
        truth.enemies.push(living[living.length - 1]!);
        truth.nextEnemy++;
    }
    truth.target = random.isChance(0.15) ? undefined : random.pickOne(living);
    return truth.target === undefined ? "no target" : `target ${truth.target.name}`;
}

function isInRange(truth: Truth, spell: (typeof SPELLS)[number]["spell"]): boolean {
    return truth.yards <= spell.maxRange!;
}

/** Casts one of the spells, as the game lets it: at a living enemy in range, the spell usable. */
function castOne(world: World, truth: Truth, random: Random): string {
    const { spell, seconds } = random.pickOne(SPELLS);
    const enemy = truth.target;
    if (enemy === undefined || enemy.isDead || !isInRange(truth, spell) || truth.unusable[spell.id] === true) return `no ${spell.name}`;
    enemy.endsAt[spell.id] = GetTime() + seconds;
    world.fire("UNIT_SPELLCAST_SUCCEEDED", "player", `cast-${spell.id}-${GetTime()}`, spell.id);
    return `cast ${spell.name}`;
}

function toggleUsable(world: World, truth: Truth, random: Random): string {
    const { spell } = random.pickOne(SPELLS);
    truth.unusable[spell.id] = truth.unusable[spell.id] !== true;
    world.state.unusableSpells[spell.id] = truth.unusable[spell.id] === true ? true : undefined;
    return `${spell.name} ${truth.unusable[spell.id] === true ? "unusable" : "usable"}`;
}

/** A fight hides the target's debuffs, peace shows them. */
function toggleFight(world: World, truth: Truth): string {
    truth.isInCombat = !truth.isInCombat;
    world.state.isInCombat = truth.isInCombat;
    if (truth.isInCombat) hideDebuffs(world.state);
    else showDebuffs(world.state);
    world.fire(truth.isInCombat ? "PLAYER_REGEN_DISABLED" : "PLAYER_REGEN_ENABLED");
    return truth.isInCombat ? "fight" : "peace";
}

function waitSome(world: World, random: Random): string {
    const seconds = random.pickOne([2, 5, 8, 12, 18, 25, 40]);
    world.advance(seconds);
    return `wait ${seconds}`;
}

/** One random change, told in the step's words. */
function changeOne(world: World, truth: Truth, random: Random): string {
    // Waits come most often (6 to 8), fights seldom: a debuff must have time to run out in the same fight
    const kind = random.pickIndex(9);
    if (kind === 0) return pickTarget(truth, random);
    if (kind === 1 && truth.target !== undefined) {
        truth.target.isDead = true;
        return `${truth.target.name} dies`;
    }
    if (kind === 2) return castOne(world, truth, random);
    if (kind === 3) {
        truth.yards = random.pickOne([8, 25, 50, 90, 130]);
        return `${truth.yards} yards`;
    }
    if (kind === 4) return toggleUsable(world, truth, random);
    return kind === 5 ? toggleFight(world, truth) : waitSome(world, random);
}

function runStep(world: World, truth: Truth, random: Random): string {
    const told = changeOne(world, truth, random);
    applyTarget(world, truth);
    world.fire("PLAYER_TARGET_CHANGED");
    world.fire("UNIT_AURA", "target");
    return told;
}

/** Should the spell's button glow now; undefined near the end of its debuff, where a tick may not have seen it yet. */
function findWanted(truth: Truth, entry: (typeof SPELLS)[number]): boolean | undefined {
    const enemy = truth.target;
    if (enemy === undefined || enemy.isDead || !isInRange(truth, entry.spell) || truth.unusable[entry.spell.id] === true) return false;
    const endsAt = enemy.endsAt[entry.spell.id];
    if (endsAt !== undefined && math.abs(endsAt - GetTime()) < EDGE) return undefined;
    return endsAt === undefined || endsAt <= GetTime();
}

describe("the Debuffs tab, by brute force", () => {
    it("lights each debuff just when the living enemy targeted lacks it, the spell in range and usable", () => {
        const wrong: string[] = [];
        for (let seed = 1; seed <= SEEDS && wrong.length < 5; seed++) {
            const random = createRandom(seed * 32452843);
            const world = createWorld(
                (state) => {
                    playAs(state, HUNTER);
                    learnSpell(state, SERPENT_STING);
                    learnSpell(state, HUNTERS_MARK);
                    state.bars[1] = SERPENT_STING.id;
                    state.bars[2] = HUNTERS_MARK.id;
                    // Half the cases begin in a fight: no aura seen yet, the lengths are the addon's own list's
                    state.isInCombat = seed % 2 === 1;
                    if (state.isInCombat) hideDebuffs(state);
                },
                { addedSpells: ADDED, shouldUseDebuffs: true },
            );
            const truth: Truth = { enemies: [], target: undefined, yards: 25, isInCombat: seed % 2 === 1, unusable: {}, nextEnemy: 1 };
            const steps: string[] = [];
            for (let step = 0; step < STEPS && wrong.length < 5; step++) {
                steps.push(runStep(world, truth, random));
                world.advance(1);
                for (const entry of SPELLS) {
                    const want = findWanted(truth, entry);
                    const glows = world.glowsOn(entry.button) > 0;
                    if (want !== undefined && glows !== want) {
                        wrong.push(`#${seed} ${entry.spell.name}: ${steps.join(", ")} -> ${tostring(glows)}`);
                    }
                }
            }
        }
        expect(`${wrong.length} wrong: ${wrong.join(" | ")}`).toBe("0 wrong: ");
    });
});

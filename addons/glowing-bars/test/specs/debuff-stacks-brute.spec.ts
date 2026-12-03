// A warrior's debuffs on the Debuffs tab, by brute force: Sunder Armor (5 stacks, 30 seconds each, in melee range) and
// Demoralizing Shout (around the warrior, 45 seconds on Forever), through random target changes among a few enemies,
// deaths, distances, casts (Sunders the enemy dodges, parries or is missed by; an ally warrior's Sunders too, out of a
// fight, as they add to the same stacks), fights that hide the target's debuffs and peace that shows them, and time. A
// model knows each enemy's stacks and ends; after each step Sunder glows exactly while the living enemy targeted is in its
// range and lacks all 5 stacks, and the shout while that enemy lacks it, wherever it stands. Each case is played from its
// seed: a failure names it.
import {
    createRandom,
    createWorld,
    describe,
    expect,
    it,
    learnSpell,
    playAs,
    targetEnemy,
    WARRIOR,
    type ClientState,
    type FakeAura,
    type Random,
    type SpellDefinition,
    type World,
} from "@wowkit/test-kit";

const DEMO_SHOUT: SpellDefinition = { id: 1160, name: "Demoralizing Shout", rank: 1, icon: 132366, isHarmful: true };
const SUNDER: SpellDefinition = { id: 7386, name: "Sunder Armor", rank: 1, icon: 132363, isHarmful: true, maxRange: 5 };
/** How long each lasts on Forever: Sunder 30 seconds, the shout 45. */
const SUNDER_SECONDS = 30;
const SHOUT_SECONDS = 45;
const SHOUT_RADIUS = 10;
const SEEDS = 16;
const STEPS = 40;
/** A debuff that ends this close to a check may be seen either way: the ticks come a little apart. */
const EDGE = 1.5;

interface Enemy {
    name: string;
    isDead: boolean;
    sunderEnd: number;
    sunderStacks: number;
    /** Who put on the last Sunder: the aura shows them as its caster. */
    sunderBy: string;
    shoutEnd: number;
}

interface Truth {
    enemies: Enemy[];
    target: Enemy | undefined;
    yards: number;
    isInCombat: boolean;
    nextEnemy: number;
}

function hideDebuffs(state: ClientState, isHidden: boolean): void {
    const secrecy = state.auraSecrecy;
    secrecy.isHiding = isHidden;
    secrecy.hidesDebuffs = isHidden;
    secrecy.hiddenSpells = isHidden ? { [SUNDER.id]: true, [DEMO_SHOUT.id]: true } : {};
    secrecy.saysRestricted = isHidden;
}

/** The target in the game as the truth has it: its debuffs (hidden in a fight), distance and life. */
function applyTarget(world: World, truth: Truth): void {
    const enemy = truth.target;
    if (enemy === undefined) {
        world.state.target = undefined;
        return;
    }
    const now = GetTime();
    const debuffs: FakeAura[] = [];
    const aura = (spell: SpellDefinition, end: number): FakeAura => ({
        name: spell.name,
        spellId: spell.id,
        expirationTime: end,
        duration: spell.id === SUNDER.id ? SUNDER_SECONDS : SHOUT_SECONDS,
        sourceUnit: "player",
    });
    if (!enemy.isDead && enemy.sunderEnd > now)
        debuffs.push({ ...aura(SUNDER, enemy.sunderEnd), stacks: enemy.sunderStacks, sourceUnit: enemy.sunderBy });
    if (!enemy.isDead && enemy.shoutEnd > now) debuffs.push(aura(DEMO_SHOUT, enemy.shoutEnd));
    targetEnemy(world.state, { name: enemy.name, yards: truth.yards, isDead: enemy.isDead, debuffs });
}

function pickTarget(truth: Truth, random: Random): string {
    const living = truth.enemies.filter((enemy) => !enemy.isDead);
    if (living.length < 3) {
        const enemy: Enemy = {
            name: `Enemy ${truth.nextEnemy}`,
            isDead: false,
            sunderEnd: 0,
            sunderStacks: 0,
            sunderBy: "player",
            shoutEnd: 0,
        };
        truth.enemies.push(enemy);
        living.push(enemy);
        truth.nextEnemy++;
    }
    truth.target = random.isChance(0.1) ? undefined : random.pickOne(living);
    return truth.target === undefined ? "no target" : `target ${truth.target.name}`;
}

/** One more stack of Sunder on the enemy, its time over again, by the player or an ally. */
function addSunder(enemy: Enemy, by: string): void {
    const now = GetTime();
    enemy.sunderStacks = enemy.sunderEnd > now ? math.min(enemy.sunderStacks + 1, 5) : 1;
    enemy.sunderEnd = now + SUNDER_SECONDS;
    enemy.sunderBy = by;
}

/** A Sunder at a living enemy in melee range; one the enemy dodges, parries or is missed by puts nothing on it. */
function castSunder(world: World, truth: Truth, random: Random): string {
    const enemy = truth.target;
    if (enemy === undefined || enemy.isDead || truth.yards > SUNDER.maxRange!) return "no sunder";
    const now = GetTime();
    const avoided = random.isChance(0.25) ? random.pickOne(["DODGE", "PARRY", "MISS"]) : undefined;
    if (avoided === undefined) addSunder(enemy, "player");
    world.fire("UNIT_SPELLCAST_SUCCEEDED", "player", `cast-sunder-${now}`, SUNDER.id);
    if (avoided !== undefined) world.fire("UNIT_COMBAT", "target", avoided, "", 0, 1);
    return avoided !== undefined ? `sunder ${string.lower(avoided)}` : `sunder (${enemy.sunderStacks})`;
}

/** An ally warrior's Sunder, out of a fight only: in one the game hides it, and no addon can know of it. */
function castAllySunder(truth: Truth): string {
    const enemy = truth.target;
    if (enemy === undefined || enemy.isDead || truth.isInCombat) return "no ally sunder";
    addSunder(enemy, "raid1");
    return `ally sunder (${enemy.sunderStacks})`;
}

/** A shout reaches the enemy targeted within its radius. */
function castShout(world: World, truth: Truth): string {
    const enemy = truth.target;
    if (enemy === undefined || enemy.isDead || truth.yards > SHOUT_RADIUS) return "no shout";
    enemy.shoutEnd = GetTime() + SHOUT_SECONDS;
    world.fire("UNIT_SPELLCAST_SUCCEEDED", "player", `cast-shout-${GetTime()}`, DEMO_SHOUT.id);
    return "shout";
}

function toggleFight(world: World, truth: Truth): string {
    truth.isInCombat = !truth.isInCombat;
    world.state.isInCombat = truth.isInCombat;
    hideDebuffs(world.state, truth.isInCombat);
    world.fire(truth.isInCombat ? "PLAYER_REGEN_DISABLED" : "PLAYER_REGEN_ENABLED");
    return truth.isInCombat ? "fight" : "peace";
}

function changeOne(world: World, truth: Truth, random: Random): string {
    // Casts and waits come most often, fights seldom: stacks must have time to build and run out in one fight
    const kind = random.pickIndex(10);
    if (kind === 0) return pickTarget(truth, random);
    if (kind === 1 && truth.target !== undefined && random.isChance(0.3)) {
        truth.target.isDead = true;
        return `${truth.target.name} dies`;
    }
    if (kind === 1) return castAllySunder(truth);
    if (kind <= 4) return castSunder(world, truth, random);
    if (kind === 5) return castShout(world, truth);
    if (kind === 6) {
        truth.yards = random.pickOne([3, 5, 8, 15, 40]);
        return `${truth.yards} yards`;
    }
    if (kind === 7) return toggleFight(world, truth);
    const seconds = random.pickOne([1, 3, 8, 15, 31]);
    world.advance(seconds);
    return `wait ${seconds}`;
}

/** Should the button glow now; undefined near a debuff's end, where a tick may not have seen it yet. */
function findWanted(truth: Truth, isSunder: boolean): boolean | undefined {
    const enemy = truth.target;
    if (enemy === undefined || enemy.isDead || (isSunder && truth.yards > SUNDER.maxRange!)) return false;
    const end = isSunder ? enemy.sunderEnd : enemy.shoutEnd;
    const now = GetTime();
    if (end > 0 && math.abs(end - now) < EDGE) return undefined;
    if (end <= now) return true;
    return isSunder && enemy.sunderStacks < 5;
}

/** A warrior with both debuffs added; in a fight that hides the target's debuffs, or not. */
function createWarrior(isInCombat: boolean): World {
    const world = createWorld(
        (state) => {
            playAs(state, WARRIOR);
            learnSpell(state, DEMO_SHOUT);
            learnSpell(state, SUNDER);
            state.bars[1] = DEMO_SHOUT.id;
            state.bars[2] = SUNDER.id;
            state.isInCombat = isInCombat;
            hideDebuffs(state, isInCombat);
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

describe("a warrior's debuffs, by brute force", () => {
    it("light Sunder Armor until its 5 stacks in range, and the shout wherever the enemy is, while either is missing", () => {
        const wrong: string[] = [];
        for (let seed = 1; seed <= SEEDS && wrong.length < 5; seed++) {
            const random = createRandom(seed * 2147483629);
            // Half the cases begin in a fight: the stacks counted from the casts alone
            const isInCombat = seed % 2 === 1;
            const world = createWarrior(isInCombat);
            const truth: Truth = { enemies: [], target: undefined, yards: 4, isInCombat, nextEnemy: 1 };
            const steps: string[] = [];
            for (let step = 0; step < STEPS && wrong.length < 5; step++) {
                steps.push(changeOne(world, truth, random));
                applyTarget(world, truth);
                world.fire("PLAYER_TARGET_CHANGED");
                world.fire("UNIT_AURA", "target");
                world.advance(1);
                for (const [button, isSunder] of [
                    [1, false],
                    [2, true],
                ] as [number, boolean][]) {
                    const want = findWanted(truth, isSunder);
                    const glows = world.glowsOn(button) > 0;
                    if (want !== undefined && glows !== want)
                        wrong.push(`#${seed} ${isSunder ? "Sunder" : "Shout"}: ${steps.join(", ")} -> ${tostring(glows)}`);
                }
            }
        }
        expect(`${wrong.length} wrong: ${wrong.join(" | ")}`).toBe("0 wrong: ");
    });
});

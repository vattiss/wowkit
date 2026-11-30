// The proc rules on a buff's stacks (beta), by brute force: a rule on Unsealed Wrath at each number of stacks from 1 to 5,
// through random fights and peace, the stacks changing, the game handing them plainly or secret, the buff's icon there or
// gone. After each change the glow is seen exactly when the stacks reach the rule's number, wherever anyone can tell
// (the aura out of a fight, the icon in one); where nobody can, it stays dark. The gates made in a fight must neither shut
// a glow out after it nor let one through below the number. Each case is played from its seed: a failure names it.
import {
    createRandom,
    createSecretNumber,
    createWorld,
    describe,
    expect,
    type FakeFrame,
    isShownThroughMasks,
    it,
    learnSpell,
    PALADIN,
    playAs,
    type Random,
    type SpellDefinition,
    type World,
} from "@wowkit/test-kit";

const UNSEALED_WRATH: SpellDefinition = { id: 1311703, name: "Unsealed Wrath", rank: 0, icon: 135959, isHelpful: true };
const SEEDS = 5;
const STEPS = 30;

/** How the buff shows now: its aura out of a fight; in one, its icon in Tracked Buffs, with its number plain or secret. */
type Shown = "aura" | "plainIcon" | "secretIcon" | "allSecretIcon" | "inactiveIcon" | "noIcon";

interface Truth {
    isInCombat: boolean;
    /** The stacks, 0 for no buff. */
    stacks: number;
    shown: Shown;
}

/** A paladin with Unsealed Wrath on button 1 and the player's rule on it at `threshold` stacks; the built-in one off. */
function createPaladin(threshold: number): World {
    const rule = {
        spellId: UNSEALED_WRATH.id,
        kind: "buffStacks",
        value: UNSEALED_WRATH.id,
        stacks: threshold,
        result: "glow",
        priority: 1,
    };
    const world = createWorld(
        (state) => {
            playAs(state, PALADIN);
            learnSpell(state, UNSEALED_WRATH);
            state.bars[1] = UNSEALED_WRATH.id;
        },
        {
            shouldUseProcRules: true,
            isCooldownManagerSetUp: true,
            procRules: [rule],
            disabledProcRules: { [`${UNSEALED_WRATH.id}:buffStacks:${UNSEALED_WRATH.id}`]: true },
            // On the button, which this test watches: by default Unsealed Wrath glows on its icon alone
            styles: { proc: { glowOn: "both" } },
        },
    );
    world.advance(1);
    return world;
}

/** Puts the truth into the game: the aura out of a fight, the icon in one. */
function applyTruth(world: World, truth: Truth): void {
    const state = world.state;
    state.auras.length = 0;
    state.trackedBuffs.length = 0;
    state.areAurasHidden = truth.isInCombat;
    if (!truth.isInCombat && truth.stacks > 0) {
        state.auras.push({ name: UNSEALED_WRATH.name, spellId: UNSEALED_WRATH.id, expirationTime: GetTime() + 15, stacks: truth.stacks });
    }
    if (truth.isInCombat && truth.stacks > 0 && truth.shown !== "noIcon") {
        const icon = { spellId: UNSEALED_WRATH.id, isActive: truth.shown !== "inactiveIcon" };
        if (truth.shown === "plainIcon") state.trackedBuffs.push({ ...icon, applications: truth.stacks });
        else if (truth.shown === "secretIcon") state.trackedBuffs.push({ ...icon, applications: createSecretNumber(truth.stacks) });
        else if (truth.shown === "allSecretIcon") state.trackedBuffs.push({ ...icon, isAuraDataSecret: true });
        else state.trackedBuffs.push(icon);
    }
}

function changeTruth(world: World, truth: Truth, random: Random): string {
    const kind = random.pickIndex(3);
    if (kind === 0) {
        truth.isInCombat = !truth.isInCombat;
        world.state.isInCombat = truth.isInCombat;
        world.fire(truth.isInCombat ? "PLAYER_REGEN_DISABLED" : "PLAYER_REGEN_ENABLED");
    } else if (kind === 1) {
        truth.stacks = random.pickIndex(6);
    }
    truth.shown = truth.isInCombat
        ? random.pickOne(["plainIcon", "secretIcon", "secretIcon", "allSecretIcon", "inactiveIcon", "noIcon"] as const)
        : "aura";
    applyTruth(world, truth);
    world.fire("UNIT_AURA", "player");
    return `${truth.isInCombat ? "fight" : "peace"} ${truth.stacks} ${truth.shown}`;
}

/** Is a glow seen on button 1: lit, and its art showing through any gate's mask? */
function isGlowSeen(world: World): boolean {
    const button = (_G as unknown as Record<string, FakeFrame>).ActionButton1;
    return world.frames.some(
        (frame) =>
            frame.parent === button &&
            frame.template === "ActionButtonSpellAlertTemplate" &&
            frame.isShown &&
            [frame.ProcStartFlipbook!, frame.ProcLoopFlipbook!].every((art) => isShownThroughMasks(art)),
    );
}

/** Should the glow be seen; undefined where the rule allows either (a buff all secret, for a rule at 1 stack). */
function findWanted(truth: Truth, threshold: number): boolean | undefined {
    if (truth.stacks === 0 || truth.shown === "noIcon" || truth.shown === "inactiveIcon") return false;
    if (truth.shown === "allSecretIcon") return threshold === 1 ? undefined : false;
    return truth.stacks >= threshold;
}

describe("the proc rules on a buff's stacks, by brute force", () => {
    it("are seen just when the stacks reach the rule's number, through fights and peace, the stacks plain or secret", () => {
        const wrong: string[] = [];
        for (let threshold = 1; threshold <= 5; threshold++) {
            for (let seed = 1; seed <= SEEDS && wrong.length < 5; seed++) {
                const random = createRandom(seed * 15485863 + threshold);
                const world = createPaladin(threshold);
                const truth: Truth = { isInCombat: false, stacks: 0, shown: "aura" };
                const steps: string[] = [];
                for (let step = 0; step < STEPS && wrong.length < 5; step++) {
                    steps.push(changeTruth(world, truth, random));
                    world.advance(1);
                    const want = findWanted(truth, threshold);
                    if (want !== undefined && isGlowSeen(world) !== want) {
                        wrong.push(`at ${threshold} #${seed}: ${steps.join(", ")} -> ${tostring(isGlowSeen(world))}`);
                    }
                }
            }
        }
        expect(`${wrong.length} wrong: ${wrong.join(" | ")}`).toBe("0 wrong: ");
    });
});

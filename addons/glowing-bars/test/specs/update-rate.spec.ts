// How often the reminders are updated (General tab, Performance): every 0.25 seconds in a fight and every 0.5 out of one by
// default, as the sliders set it, at once. A cooldown that changes with no event shows only at a tick: the time from one
// tick to the next is how long its start takes to show after its end did.
import { createRandom, createWorld, describe, expect, it, type World } from "@wowkit/test-kit";
import { RECKLESSNESS, setUpWarrior } from "./table.helpers";

/** A warrior whose Recklessness (button 2) glows whenever it is ready, in a fight and out of one; running now. */
function createWarrior(saved: Record<string, unknown> = {}, isInCombat = false): World {
    const world = createWorld(
        (state) => {
            setUpWarrior(state);
            state.isInCombat = isInCombat;
        },
        { styles: { readyCooldown: { when: "always", glowTime: 0 } }, ...saved },
    );
    startCooldown(world);
    world.advance(3);
    return world;
}

function startCooldown(world: World): void {
    world.state.cooldowns[RECKLESSNESS.id] = { start: GetTime(), duration: 60 };
}

/** Steps the clock until the check holds; the seconds it took. */
function waitFor(world: World, isDone: () => boolean): number {
    let waited = 0;
    while (!isDone()) {
        if (waited > 5) throw new Error("no tick in 5 seconds");
        world.advance(0.05);
        waited += 0.05;
    }
    return waited;
}

/** The seconds from one tick to the next: the cooldown's end shows at one, its start at the next. */
function measureTickGap(world: World): number {
    world.state.cooldowns[RECKLESSNESS.id] = undefined;
    waitFor(world, () => world.glowsOn(2) === 1);
    startCooldown(world);
    return waitFor(world, () => world.glowsOn(2) === 0);
}

function expectGap(world: World, seconds: number): void {
    const gap = measureTickGap(world);
    if (math.abs(gap - seconds) > 0.01) throw new Error(string.format("a tick every %.2f s, not %.2f s", gap, seconds));
}

describe("the update rate", () => {
    it("is every 0.25 seconds in a fight and every 0.5 out of one by default", () => {
        expectGap(createWarrior({}, true), 0.25);
        expectGap(createWarrior(), 0.5);
    });

    it("follows the slider in a fight at once, quicker and slower", () => {
        const world = createWarrior({}, true);
        world.setOption("inCombatUpdateMs", 100);
        expectGap(world, 0.1);
        world.setOption("inCombatUpdateMs", 1000);
        expectGap(world, 1);
    });

    it("follows the slider out of a fight at once, quicker and slower", () => {
        const world = createWarrior();
        world.setOption("outOfCombatUpdateMs", 100);
        expectGap(world, 0.1);
        world.setOption("outOfCombatUpdateMs", 2000);
        expectGap(world, 2);
    });

    it("keeps each slider to its own: the fight's leaves the time out of it alone", () => {
        const world = createWarrior();
        world.setOption("inCombatUpdateMs", 1000);
        expectGap(world, 0.5);
        world.state.isInCombat = true;
        expectGap(world, 1);
    });

    it("puts a saved time right: within its range, on a step of the clock, the default when it is no number", () => {
        const world = createWarrior({ inCombatUpdateMs: 5000, outOfCombatUpdateMs: "soon" });
        expect(world.getSavedSettings()?.inCombatUpdateMs).toBe(1000);
        expect(world.getSavedSettings()?.outOfCombatUpdateMs).toBe(500);
        expect(createWarrior({ inCombatUpdateMs: 20, outOfCombatUpdateMs: 333 }).getSavedSettings()?.outOfCombatUpdateMs).toBe(350);
        expect(createWarrior({ inCombatUpdateMs: 20 }).getSavedSettings()?.inCombatUpdateMs).toBe(100);
    });
});

describe("the update rate, by fuzzing", () => {
    it("keeps to random times set while it runs, in a fight and out of one, each slider to its own", () => {
        const wrong: string[] = [];
        for (let seed = 1; seed <= 6 && wrong.length < 3; seed++) {
            const random = createRandom(seed * 49979687);
            const world = createWarrior();
            const set = { inCombatUpdateMs: 250, outOfCombatUpdateMs: 500 };
            const steps: string[] = [];
            for (let step = 0; step < 8 && wrong.length < 3; step++) {
                if (random.isChance(0.5)) {
                    const key = random.isChance(0.5) ? "inCombatUpdateMs" : "outOfCombatUpdateMs";
                    set[key] = 100 + 50 * random.pickIndex(key === "inCombatUpdateMs" ? 19 : 39);
                    world.setOption(key, set[key]);
                    steps.push(`${key}=${set[key]}`);
                } else {
                    world.state.isInCombat = !world.state.isInCombat;
                    steps.push(world.state.isInCombat ? "fight" : "peace");
                }
                const seconds = (world.state.isInCombat ? set.inCombatUpdateMs : set.outOfCombatUpdateMs) / 1000;
                const gap = measureTickGap(world);
                if (math.abs(gap - seconds) > 0.01) wrong.push(`#${seed}: ${steps.join(", ")} -> ${gap} s, want ${seconds} s`);
            }
        }
        expect(`${wrong.length} wrong: ${wrong.join(" | ")}`).toBe("0 wrong: ");
    });
});

// The reminders keep quiet while the player is mounted, on a flight path or dead, each as its switch on the General tab
// says: all three on by default.
import { createWorld, describe, expect, it, type World } from "@wowkit/test-kit";
import { setUpWarrior, useAndRecoverRecklessness } from "./table.helpers";

const RECKLESSNESS_BUTTON = 2;

/** A warrior in a fight, Recklessness ready again and glowing on button 2, with these settings. */
function createWarrior(saved?: Record<string, unknown>): World {
    const world = createWorld((state) => setUpWarrior(state), saved);
    world.advance(1);
    useAndRecoverRecklessness(world);
    return world;
}

/** Does Recklessness glow once the player is in this state? */
function glowsWhen(saved: Record<string, unknown> | undefined, enter: (world: World) => void): number {
    const world = createWarrior(saved);
    expect(world.glowsOn(RECKLESSNESS_BUTTON)).toBe(1);
    enter(world);
    world.advance(1);
    return world.glowsOn(RECKLESSNESS_BUTTON);
}

const MOUNT = (world: World) => {
    world.state.isMounted = true;
};
const FLY = (world: World) => {
    world.state.isOnTaxi = true;
    world.state.isMounted = true;
};
const DIE = (world: World) => {
    world.state.isPlayerDead = true;
};

describe("the glows while mounted, on a flight path or dead", () => {
    it("go out in each by default", () => {
        expect(glowsWhen(undefined, MOUNT)).toBe(0);
        expect(glowsWhen(undefined, FLY)).toBe(0);
        expect(glowsWhen(undefined, DIE)).toBe(0);
    });

    it("stay in each with its switch off, the others still keeping quiet", () => {
        expect(glowsWhen({ shouldStayQuietWhenMounted: false }, MOUNT)).toBe(1);
        expect(glowsWhen({ shouldStayQuietWhenMounted: false }, FLY)).toBe(0);
        expect(glowsWhen({ shouldStayQuietOnTaxi: false }, FLY)).toBe(1);
        expect(glowsWhen({ shouldStayQuietOnTaxi: false }, MOUNT)).toBe(0);
        expect(glowsWhen({ shouldStayQuietWhenDead: false }, DIE)).toBe(1);
        expect(glowsWhen({ shouldStayQuietWhenDead: false }, MOUNT)).toBe(0);
    });
});

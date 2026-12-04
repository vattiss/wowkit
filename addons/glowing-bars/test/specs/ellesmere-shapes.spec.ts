// EllesmereUI's round action buttons (a CurseForge report): EllesmereUI can give its buttons a shape, a circle among
// them, which it keeps in its Action Bars module's table of the buttons. A circle gets the round glow, any other shape
// the square one, in the suite and in the standalone Action Bars alike, after a reload too (nothing to register).
import { createWorld, describe, expect, it, learnSpell, playAs, PRIEST, FORTITUDE, reloadWorld, type World } from "@wowkit/test-kit";

/** EllesmereUI's Action Bar 2 starts at its button 61 (slot 61). */
const SLOT = 61;
const BUTTON = `EABButton${SLOT}`;

/** Where EllesmereUI's modules are: the suite's global and Action Bars module, or the standalone Action Bars'. */
const SUITE = { core: "EllesmereUI", module: "EllesmereUIActionBars" };
const STANDALONE = { core: "EUICoreStandaloneActionBars", module: "EUIStandaloneActionBars" };

type Globals = Record<string, unknown>;

/** A priest missing Fortitude, which is on EllesmereUI's Action Bar 2 only, with these settings; logged in, its buttons made. */
function login(saved?: Record<string, unknown>): World {
    const world = createWorld((state) => {
        playAs(state, PRIEST);
        learnSpell(state, FORTITUDE);
        state.hasEllesmere = true;
        state.bars[SLOT] = FORTITUDE.id;
    }, saved);
    world.advance(2);
    return world;
}

/** EllesmereUI loaded where `at` says, its table of the buttons this; the table, to change shapes in. */
function loadEllesmere(at: { core: string; module: string }, buttons: unknown = new LuaTable()): unknown {
    (_G as unknown as Globals)[at.core] = { _ModuleNS: { [at.module]: { _eabFD: buttons } } };
    return buttons;
}

/** EllesmereUI's table of the buttons, with this shape applied to the button from its start, as EllesmereUI does as it makes it. */
function makeButtons(shape: string | undefined): unknown {
    const data = shape !== undefined ? { shapeApplied: true, shapeName: shape } : {};
    return setmetatable(new LuaTable(), {
        __index: (_buttons: unknown, button: unknown) =>
            type(button) === "table" && (button as { name?: string }).name === BUTTON ? data : undefined,
    });
}

/** EllesmereUI gives the button this shape (undefined: it takes the shape off). */
function applyShape(world: World, buttons: unknown, shape: string | undefined): void {
    const button = world.findFrame((frame) => frame.name === BUTTON);
    (buttons as LuaTable<object, unknown>).set(button as object, shape !== undefined ? { shapeApplied: true, shapeName: shape } : {});
}

/** Is the glow on the button the round one (no square spell alert), with the glow lit? Undefined while none is lit. */
function isGlowRound(world: World): boolean | undefined {
    if (world.glowsOnFrame(BUTTON) !== 1) return undefined;
    const button = world.findFrame((frame) => frame.name === BUTTON);
    return !world.frames.some((frame) => frame.parent === button && frame.template === "ActionButtonSpellAlertTemplate" && frame.isShown);
}

/** What `check` gives, EllesmereUI gone again after, whatever happens. */
function withoutLeftovers<T>(check: () => T): T {
    const [didSucceed, result] = pcall(check);
    (_G as unknown as Globals)[SUITE.core] = undefined;
    (_G as unknown as Globals)[STANDALONE.core] = undefined;
    if (!didSucceed) error(result);
    return result;
}

/** The glow on the button, round or not, with EllesmereUI where `at` says giving it this shape, and these settings. */
function readRoundness(at: { core: string; module: string }, shape?: string, saved?: Record<string, unknown>): boolean | undefined {
    return withoutLeftovers(() => {
        loadEllesmere(at, makeButtons(shape));
        const world = login(saved);
        world.advance(5);
        return isGlowRound(world);
    });
}

describe("EllesmereUI's button shapes", () => {
    it("give a circle the round glow, in the suite and in the standalone Action Bars", () => {
        expect(readRoundness(SUITE, "circle")).toBe(true);
        expect(readRoundness(STANDALONE, "circle")).toBe(true);
    });

    it("give any other shape, or none, the square glow", () => {
        for (const shape of ["square", "csquare", "hexagon", "diamond", undefined]) expect(readRoundness(SUITE, shape)).toBe(false);
    });

    it("give way to All buttons: a square gets the round glow too", () => {
        expect(readRoundness(SUITE, "square", { roundGlowOn: "all" })).toBe(true);
    });

    it("keep the square glow without EllesmereUI's table, or with one not as expected", () => {
        const world = login();
        world.advance(5);
        expect(isGlowRound(world)).toBe(false);
        for (const odd of [7, "circle", { [BUTTON]: true }]) {
            const isRound = withoutLeftovers(() => {
                const world = login();
                loadEllesmere(SUITE, odd);
                world.advance(5);
                return isGlowRound(world);
            });
            expect(isRound).toBe(false);
        }
    });

    it("are found in the standalone Action Bars when the suite's global is something else", () => {
        const isRound = withoutLeftovers(() => {
            (_G as unknown as Globals)[SUITE.core] = 7;
            loadEllesmere(STANDALONE, makeButtons("circle"));
            const world = login();
            world.advance(5);
            return isGlowRound(world);
        });
        expect(isRound).toBe(true);
    });

    it("follow a shape changed in EllesmereUI's options: round from the next glow, square again once taken off", () => {
        /** The buff is cast and runs out: the glow goes and comes again. */
        function glowAgain(world: World): void {
            world.state.auras.push(world.makeAura(FORTITUDE.name, FORTITUDE.id, 1800));
            world.fire("UNIT_AURA", "player");
            world.advance(2);
            world.state.auras = [];
            world.fire("UNIT_AURA", "player");
            world.advance(5);
        }
        const [round, square] = withoutLeftovers(() => {
            const buttons = loadEllesmere(SUITE);
            const world = login();
            world.advance(5);
            applyShape(world, buttons, "circle");
            glowAgain(world);
            const isRound = isGlowRound(world);
            applyShape(world, buttons, undefined);
            glowAgain(world);
            return [isRound, isGlowRound(world)];
        });
        expect(round).toBe(true);
        expect(square).toBe(false);
    });

    it("are read again after a reload, with nothing registered", () => {
        const isRound = withoutLeftovers(() => {
            const before = login();
            loadEllesmere(STANDALONE, makeButtons("circle"));
            const world = reloadWorld(before);
            world.advance(5);
            return isGlowRound(world);
        });
        expect(isRound).toBe(true);
    });
});

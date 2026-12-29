import {
    beforeEach,
    describe,
    expect,
    it,
    learnSpell,
    playAs,
    createWorld,
    type World,
    FORTITUDE,
    INNER_FIRE,
    PRIEST,
    SMITE_RANK_1,
    SMITE_RANK_2,
} from "@wowkit/test-kit";
import { switchInTable } from "./table.helpers";

describe("a priest", () => {
    let world!: World;

    // Fortitude is on the first button, Smite rank 1 on the second; Inner Fire is learned but on no bar.
    // The old rank of Smite plays no sound here, so the sounds are the buffs' own.
    beforeEach(() => {
        world = createWorld(
            (state) => {
                playAs(state, PRIEST);
                for (const spell of [FORTITUDE, INNER_FIRE, SMITE_RANK_1, SMITE_RANK_2]) learnSpell(state, spell);
                state.bars[1] = FORTITUDE.id;
                state.bars[2] = SMITE_RANK_2.id;
            },
            { styles: { oldRank: { sound: "none" }, missingBuff: { isMessageOn: true } } },
        );
    });

    describe("at login", () => {
        it("greets in the chat", () => {
            expect(world.chat[0]).toContain("Loaded. Type /gb");
        });

        it("does not greet once the player switched the login message off", () => {
            const quiet = createWorld((state) => playAs(state, PRIEST), { shouldShowGreeting: false });
            expect(quiet.chat.some((line) => line.includes("/gb"))).toBe(false);
        });

        it("has the switch of the login message on the Settings page, on by default", () => {
            expect(world.hasOption("shouldShowGreeting")).toBe(true);
            expect(world.getSavedSettings()?.shouldShowGreeting).toBe(true);
        });

        it("keeps its settings in the character's saved variables", () => {
            expect(world.getSavedSettings()?.isMissingBuffEnabled).toBe(true);
        });

        it("adds its page to the options", () => {
            expect(world.hasOption("isDisabled")).toBe(true);
        });
    });

    describe("a missing buff", () => {
        it("glows on its action button", () => {
            expect(world.glowsOn(1)).toBe(1);
        });

        it("leaves the other buttons alone", () => {
            expect(world.glowsOn(2)).toBe(0);
        });

        it("is named when it is on no action bar", () => {
            expect(world.notice()).toContain("(not on your action bars): Inner Fire");
        });

        it("makes no sound unless the player picked one", () => {
            expect(world.sounds.length).toBe(0);
        });
    });

    describe("once the buff is on the player", () => {
        beforeEach(() => {
            world.state.auras.push(world.makeAura(FORTITUDE.name, FORTITUDE.id, 1800));
            world.fire("UNIT_AURA", "player");
            world.advance(1);
        });

        it("the glow goes out", () => {
            expect(world.glowsOn(1)).toBe(0);
        });

        it("the buff still counts in combat, while the game hides the auras", () => {
            world.state.isInCombat = true;
            world.state.areAurasHidden = true;
            world.advance(1);
            expect(world.glowsOn(1)).toBe(0);
        });
    });

    // In combat the game hides the player's auras; the addon remembers the cast instead
    describe("a buff cast in combat", () => {
        it("counts although the game hides the auras", () => {
            world.state.isInCombat = true;
            world.state.areAurasHidden = true;
            world.fire("UNIT_SPELLCAST_SUCCEEDED", "player", "cast-guid", FORTITUDE.id);
            world.advance(1);
            expect(world.glowsOn(1)).toBe(0);
        });
    });

    describe("the switch of a buff in the table", () => {
        it("is saved when the player switches the buff off", () => {
            switchInTable(world, INNER_FIRE.name, false);
            const enabledBuffs = world.getSavedSettings()?.enabledBuffs as Record<string, boolean | undefined>;
            expect(enabledBuffs.InnerFire).toBe(false);
        });

        it("is not stored when it is back at its default", () => {
            switchInTable(world, INNER_FIRE.name, false);
            switchInTable(world, INNER_FIRE.name, true);
            const enabledBuffs = world.getSavedSettings()?.enabledBuffs as Record<string, boolean | undefined>;
            expect(enabledBuffs.InnerFire).toBeUndefined();
        });
    });

    it("stays quiet while resting in town", () => {
        world.setOption("shouldStayQuietInTowns", true);
        world.state.isResting = true;
        world.fire("PLAYER_UPDATE_RESTING");
        world.advance(1);
        expect(world.glowsOn(1)).toBe(0);
    });
});

describe("a priest who eats or drinks", () => {
    it("still sees its missing buff glow", () => {
        for (const name of ["Food", "Drink", "Nutritious Food", "Nutritious Drink"]) {
            const world = createWorld((state) => {
                playAs(state, PRIEST);
                learnSpell(state, FORTITUDE);
                state.bars[1] = FORTITUDE.id;
                state.auras.push({ name, spellId: 433, expirationTime: 1000 + 30 });
            });
            expect(world.glowsOn(1)).toBe(1);
        }
    });
});

describe("the message of a missing buff", () => {
    it("is off unless the player switched it on: the glow is the reminder", () => {
        const world = createWorld((state) => {
            playAs(state, PRIEST);
            for (const spell of [FORTITUDE, INNER_FIRE]) learnSpell(state, spell);
            state.bars[1] = FORTITUDE.id;
        });
        expect(world.glowsOn(1)).toBe(1);
        expect(world.notice()).toBe("");
    });
});

describe("a buff that runs out in a fight (issue #128)", () => {
    /**
     * A priest in a fight with 20 seconds left of Inner Fire, the only buff, which the game hides or lists: then also for this
     * long after its end, with no time left.
     */
    function runOut(isHidden: boolean, lingers: number): World {
        const world = createWorld((state) => {
            playAs(state, PRIEST);
            learnSpell(state, INNER_FIRE);
            state.bars[1] = INNER_FIRE.id;
        });
        world.state.auras.push({
            name: INNER_FIRE.name,
            spellId: INNER_FIRE.id,
            expirationTime: GetTime() + 20,
            duration: 600,
            sourceUnit: "player",
        });
        world.advance(3);
        world.state.isInCombat = true;
        world.state.areAurasHidden = isHidden;
        world.fire("PLAYER_REGEN_DISABLED");
        world.advance(16);
        expect(world.glowsOn(1)).toBe(0);
        world.advance(1 + lingers);
        world.state.auras.length = 0;
        world.advance(2);
        return world;
    }

    it("glows in the fight while the game hides the buffs", () => {
        expect(runOut(true, 0).glowsOn(1)).toBe(1);
    });

    it("glows in the fight when the game lists it a moment longer, with no time left", () => {
        expect(runOut(false, 1).glowsOn(1)).toBe(1);
    });

    it("keeps its early glow (Before) as its time runs out, with no break", () => {
        const world = createWorld(
            (state) => {
                playAs(state, PRIEST);
                learnSpell(state, INNER_FIRE);
                state.bars[1] = INNER_FIRE.id;
            },
            { spellStyles: { "missingBuff:Inner Fire": { before: 5 } } },
        );
        const expirationTime = GetTime() + 8;
        world.state.auras.push({ name: INNER_FIRE.name, spellId: INNER_FIRE.id, expirationTime, duration: 600, sourceUnit: "player" });
        world.advance(4);
        for (let step = 0; step < 20; step++) {
            expect(world.glowsOn(1)).toBe(1);
            world.advance(0.25);
        }
    });
});

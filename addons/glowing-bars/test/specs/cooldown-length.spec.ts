// The length of a cooldown in a fight, where the game hides the cooldowns (issue #102): a cast counts from the length the
// game showed for the spell's own cast before (talents shorten it: Improved Fire Blast makes Fire Blast's 8 seconds 6),
// kept through a /reload, forgotten when the talents change; else from the spell's base cooldown. A cooldown running since
// before the login, or begun by another spell, teaches nothing: it may be shorter than the spell's own.
import {
    createWorld,
    describe,
    expect,
    it,
    learnSpell,
    MAGE,
    playAs,
    reloadWorld,
    type SpellDefinition,
    type World,
} from "@wowkit/test-kit";

const FIRE_BLAST: SpellDefinition = { id: 10199, name: "Fire Blast", rank: 7, icon: 135807, isHarmful: true, cooldownSeconds: 8 };
const TALENTED = 6;

/** A mage with Fire Blast on button 1, added as a ready cooldown that glows whenever it is ready. */
function createMage(saved: Record<string, unknown> = {}, setUp?: (state: World["state"]) => void): World {
    const world = createWorld(
        (state) => {
            playAs(state, MAGE);
            learnSpell(state, FIRE_BLAST);
            state.bars[1] = FIRE_BLAST.id;
            setUp?.(state);
        },
        { addedSpells: [{ id: FIRE_BLAST.id, reminderType: "readyCooldown" }], styles: { readyCooldown: { when: "always" } }, ...saved },
    );
    world.advance(1);
    return world;
}

/** Casts Fire Blast; out of a fight the game shows its talented cooldown. */
function cast(world: World): void {
    world.fire("UNIT_SPELLCAST_SUCCEEDED", "player", `cast-${GetTime()}`, FIRE_BLAST.id);
    world.state.cooldowns[FIRE_BLAST.id] = { start: GetTime(), duration: TALENTED };
}

/** A cast out of a fight, its cooldown seen to the end: the game showed its length. */
function castAtPeace(world: World): void {
    cast(world);
    world.advance(TALENTED + 1);
    world.state.cooldowns[FIRE_BLAST.id] = undefined;
    world.advance(1);
}

/** A fight, the game hiding the cooldowns; a cast in it. The seconds after the cast its button glows again. */
function measureInFight(world: World): number {
    world.state.isInCombat = true;
    world.state.areCooldownsHidden = true;
    world.fire("PLAYER_REGEN_DISABLED");
    world.advance(1);
    cast(world);
    // A tick sees the cast: the glow of its last return goes out
    world.advance(0.5);
    let waited = 0.5;
    while (world.glowsOn(1) === 0 && waited < 15) {
        world.advance(0.25);
        waited += 0.25;
    }
    return waited;
}

describe("a cooldown in a fight that hides it", () => {
    it("starts a spell's reminder early and plays its sound only once through the actual return", () => {
        const world = createMage({
            spellStyles: { "readyCooldown:Fire Blast": { before: 0.7, sound: "custom:Test:1" } },
            styles: { readyCooldown: { when: "inCombat" } },
        });
        const file = "Interface\\AddOns\\Test\\custom1.ogg";
        world.state.soundFiles = [file];
        world.state.isInCombat = true;
        world.state.areCooldownsHidden = true;
        world.fire("PLAYER_REGEN_DISABLED");
        cast(world);
        world.advance(7.2);
        expect(world.state.playedSoundFiles).toEqual([]);
        world.advance(0.5);
        expect(world.state.playedSoundFiles).toEqual([file]);
        world.advance(1);
        expect(world.state.playedSoundFiles).toEqual([file]);
    });

    describe("told by its icon in the Cooldown Manager, with a Before", () => {
        /** The seconds after the cast (or the login) its button glows, and how often its sound played until well after the end. */
        function measureWithIcon(before: number, isCastSeen: boolean, iconOutAt = 8.5): { glowsAt: number; sounds: number } {
            const file = "Interface\\AddOns\\Test\\custom1.ogg";
            const world = createMage(
                { spellStyles: { "readyCooldown:Fire Blast": { before, sound: "custom:Test:1", when: "inCombat" } } },
                (state) => {
                    state.soundFiles = [file];
                    state.isInCombat = true;
                    state.areCooldownsHidden = true;
                    state.trackedBuffs.push({ spellId: FIRE_BLAST.id, isActive: false, isInSpellsTab: true, isOnCooldown: !isCastSeen });
                },
            );
            const icon = world.state.trackedBuffs[0]!;
            if (isCastSeen) cast(world);
            icon.isOnCooldown = true;
            let glowsAt = 0;
            for (let waited = 0.1; waited < iconOutAt + 3; waited += 0.1) {
                world.advance(0.1);
                // The icon goes out a moment after the 8 seconds the addon counts
                if (waited >= iconOutAt) icon.isOnCooldown = false;
                if (glowsAt === 0 && world.glowsOn(1) > 0) glowsAt = waited;
            }
            return { glowsAt, sounds: world.state.playedSoundFiles.length };
        }

        it("glows that early, under a second too, and sounds once though the icon runs on a moment", () => {
            for (const before of [0.5, 0.7, 2]) {
                const { glowsAt, sounds } = measureWithIcon(before, true);
                expect(glowsAt >= 8 - before - 0.05 && glowsAt < 8 - before + 0.4).toBe(true);
                expect(sounds).toBe(1);
            }
        });

        it("reminds again at the true end of one that lasts longer than the addon thought", () => {
            expect(measureWithIcon(0.5, true, 15).sounds).toBe(2);
        });

        it("waits for the icon where the addon does not know when it ends (a reload in a fight)", () => {
            for (const before of [0.5, 2]) {
                const { glowsAt, sounds } = measureWithIcon(before, false);
                expect(glowsAt >= 8.5).toBe(true);
                expect(sounds).toBe(1);
            }
        });
    });

    it("reminds at the usual time, after each cast, with a Before longer than the whole cooldown", () => {
        const world = createMage({ styles: { readyCooldown: { when: "always", before: 10 } } });
        for (let count = 0; count < 2; count++) {
            const seconds = measureInFight(world);
            expect(seconds >= 7.5 && seconds < 8.5).toBe(true);
        }
    });

    it("keeps the usual timing for a spell without an early reminder", () => {
        const world = createMage({ spellStyles: { "readyCooldown:Other": { before: 2 } } });
        expect(measureInFight(world) >= 7.75).toBe(true);
    });

    it("comes back after the length the game showed for its cast, talents included, not its base length", () => {
        const world = createMage();
        castAtPeace(world);
        expect(world.getSavedSettings()?.cooldownLengths).toEqual({ [string.format("%d", FIRE_BLAST.id)]: TALENTED });
        const waited = measureInFight(world);
        expect(waited > TALENTED - 0.5 && waited <= TALENTED + 0.75).toBe(true);
    });

    it("keeps that length through a /reload", () => {
        const first = createMage();
        castAtPeace(first);
        const world = reloadWorld(first);
        world.advance(1);
        const waited = measureInFight(world);
        expect(waited > TALENTED - 0.5 && waited <= TALENTED + 0.75).toBe(true);
    });

    it("forgets it when the talents change, and goes by the base length until it is shown again", () => {
        const world = createMage();
        castAtPeace(world);
        world.advance(10);
        world.fire("CHARACTER_POINTS_CHANGED");
        expect(world.getSavedSettings()?.cooldownLengths).toEqual({});
        expect(measureInFight(world) > TALENTED + 1).toBe(true);
    });

    it("forgets nothing for the talent events of the loading itself", () => {
        const world = createMage({ cooldownLengths: { [string.format("%d", FIRE_BLAST.id)]: TALENTED } });
        world.fire("PLAYER_TALENT_UPDATE");
        expect(world.getSavedSettings()?.cooldownLengths).toEqual({ [string.format("%d", FIRE_BLAST.id)]: TALENTED });
    });

    it("learns nothing from a cooldown running since before the login, nor from one no cast of the spell began", () => {
        const world = createMage({}, (state) => (state.cooldowns[FIRE_BLAST.id] = { start: GetTime(), duration: 3 }));
        world.advance(4);
        expect(world.getSavedSettings()?.cooldownLengths).toEqual({});
        // A lockout another spell began
        world.state.cooldowns[FIRE_BLAST.id] = { start: GetTime(), duration: 2 };
        world.advance(3);
        expect(world.getSavedSettings()?.cooldownLengths).toEqual({});
    });
});

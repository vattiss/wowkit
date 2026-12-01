// The proc rules (beta, "Use advanced proc rules"): the player's own rules beside the class's, by priority, with a result
// and a group. Switched off, the built-in engine goes on as before and the rules do nothing.
import {
    createWorld,
    describe,
    expect,
    it,
    learnSpell,
    MAGE,
    PALADIN,
    playAs,
    targetEnemy,
    WARRIOR,
    type FakeFrame,
    type SpellDefinition,
    type World,
} from "@wowkit/test-kit";
import { showTab, toggleTable } from "./table.helpers";

const HOLY_STRIKE: SpellDefinition = { id: 407676, name: "Holy Strike", rank: 1, icon: 135891, isHarmful: true };
const HOLY_SHIELD = { id: 20925, name: "Holy Shield" };
const EXORCISM: SpellDefinition = { id: 879, name: "Exorcism", rank: 1, icon: 135903, maxRange: 30, isHarmful: true, cooldownSeconds: 15 };
const REVENGE: SpellDefinition = { id: 6572, name: "Revenge", rank: 1, icon: 132353, isHarmful: true, cooldownSeconds: 5 };
const UNDEAD = 6;
const DEMON = 3;

/** A paladin with Holy Strike on button 1 and Exorcism on 2, with these saved settings, the rules on unless they say. */
function createPaladin(saved: Record<string, unknown>, setUp?: (world: World) => void): World {
    const world = createWorld(
        (state) => {
            playAs(state, PALADIN);
            learnSpell(state, HOLY_STRIKE);
            learnSpell(state, EXORCISM);
            state.spells[HOLY_SHIELD.id] = { ...HOLY_SHIELD, rank: 1, icon: 135880 };
            state.bars[1] = HOLY_STRIKE.id;
            state.bars[2] = EXORCISM.id;
        },
        { shouldUseProcRules: true, ...saved },
    );
    setUp?.(world);
    world.advance(1);
    return world;
}

function giveHolyShield(world: World): void {
    world.state.auras.push(world.makeAura(HOLY_SHIELD.name, HOLY_SHIELD.id, 10));
}

const HOLY_STRIKE_BY_SHIELD = { spellId: HOLY_STRIKE.id, kind: "buff", value: HOLY_SHIELD.id, result: "glow", priority: 1 };

describe("a proc rule of the player's", () => {
    it("lights Holy Strike in the role it asks for, and not in another or with none", () => {
        const asTank = { spellId: HOLY_STRIKE.id, kind: "myRole", value: 1, result: "glow", priority: 1 };
        const inRole = (role?: string) => createPaladin({ procRules: [asTank] }, (world) => (world.state.groupRole = role));
        expect(inRole("TANK").glowsOn(1)).toBe(1);
        expect(inRole("HEALER").glowsOn(1)).toBe(0);
        expect(inRole(undefined).glowsOn(1)).toBe(0);
    });

    it("keeps Holy Strike dark by a No glow rule of the role, over a buff rule of a higher number", () => {
        const darkAsHealer = { spellId: HOLY_STRIKE.id, kind: "myRole", value: 2, result: "noGlow", priority: 1 };
        const shieldSecond = { ...HOLY_STRIKE_BY_SHIELD, priority: 2 };
        const asHealer = createPaladin({ procRules: [darkAsHealer, shieldSecond] }, (world) => {
            world.state.groupRole = "HEALER";
            giveHolyShield(world);
        });
        expect(asHealer.glowsOn(1)).toBe(0);
        const asDamage = createPaladin({ procRules: [darkAsHealer, shieldSecond] }, (world) => {
            world.state.groupRole = "DAMAGER";
            giveHolyShield(world);
        });
        expect(asDamage.glowsOn(1)).toBe(1);
    });

    it("lights Holy Strike while Holy Shield is up, and not without it", () => {
        expect(createPaladin({ procRules: [HOLY_STRIKE_BY_SHIELD] }, giveHolyShield).glowsOn(1)).toBe(1);
        expect(createPaladin({ procRules: [HOLY_STRIKE_BY_SHIELD] }).glowsOn(1)).toBe(0);
    });

    it("does nothing while the rules are switched off", () => {
        const world = createPaladin({ shouldUseProcRules: false, procRules: [HOLY_STRIKE_BY_SHIELD] }, giveHolyShield);
        expect(world.glowsOn(1)).toBe(0);
    });

    it("keeps the spell dark by a No glow rule of a lower number, but not of a higher one", () => {
        const darkFirst = { spellId: HOLY_STRIKE.id, kind: "usable", result: "noGlow", priority: 1 };
        const shieldSecond = { ...HOLY_STRIKE_BY_SHIELD, priority: 2 };
        expect(createPaladin({ procRules: [darkFirst, shieldSecond] }, giveHolyShield).glowsOn(1)).toBe(0);
        const darkLater = { ...darkFirst, priority: 2 };
        expect(createPaladin({ procRules: [darkLater, HOLY_STRIKE_BY_SHIELD] }, giveHolyShield).glowsOn(1)).toBe(1);
    });

    it("lights the spell when a Glow and a No glow rule of the same number both hold", () => {
        const darkToo = { spellId: HOLY_STRIKE.id, kind: "usable", result: "noGlow", priority: 1 };
        expect(createPaladin({ procRules: [darkToo, HOLY_STRIKE_BY_SHIELD] }, giveHolyShield).glowsOn(1)).toBe(1);
    });

    it("takes the look of its group's row", () => {
        const grouped = { ...HOLY_STRIKE_BY_SHIELD, group: "shield" };
        const world = createPaladin(
            { procRules: [grouped], spellStyles: { "proc:Holy Strike (shield)": { glowPercent: 40 } } },
            giveHolyShield,
        );
        expect(world.glowAlphasOn(1)).toEqual([0.4]);
    });
});

describe("a built-in proc rule switched off", () => {
    it("leaves the other rules of its spell: Exorcism on a demon, not on an undead", () => {
        const saved = { disabledProcRules: { [`${EXORCISM.id}:targetType:${UNDEAD}`]: true } };
        const onUndead = createPaladin(saved, (world) => targetEnemy(world.state, { yards: 20, creatureTypeId: UNDEAD }));
        expect(onUndead.glowsOn(2)).toBe(0);
        const onDemon = createPaladin(saved, (world) => targetEnemy(world.state, { yards: 20, creatureTypeId: DEMON }));
        expect(onDemon.glowsOn(2)).toBe(1);
    });
});

describe("Revenge by the proc rules", () => {
    function createWarrior(saved: Record<string, unknown>): World {
        const world = createWorld(
            (state) => {
                playAs(state, WARRIOR);
                learnSpell(state, REVENGE);
                state.bars[1] = REVENGE.id;
                state.unusableSpells[REVENGE.id] = true;
                state.isInCombat = true;
            },
            { shouldUseProcRules: true, ...saved },
        );
        world.advance(1);
        return world;
    }

    it("tells a block, a dodge and a parry apart: a dodge alone can have a group of its own", () => {
        const saved = {
            disabledProcRules: { "6572:afterDodge": true },
            procRules: [{ spellId: REVENGE.id, kind: "afterDodge", result: "glow", priority: 1, group: "dodge" }],
            spellStyles: { "proc:Revenge (dodge)": { glowPercent: 40 } },
        };
        const dodged = createWarrior(saved);
        dodged.fire("UNIT_COMBAT", "player", "DODGE", "", 0, 1);
        dodged.advance(0.5);
        expect(dodged.glowAlphasOn(1)).toEqual([0.4]);
        const blocked = createWarrior(saved);
        blocked.fire("UNIT_COMBAT", "player", "BLOCK", "", 0, 1);
        blocked.advance(0.5);
        expect(blocked.glowAlphasOn(1)).toEqual([1]);
    });
});

describe("Arcane Missiles by the proc rules", () => {
    const MISSILES: SpellDefinition = { id: 5143, name: "Arcane Missiles", rank: 1, icon: 136096, maxRange: 30, isHarmful: true };
    const BARRAGE = 400588;
    const CLEARCASTING = 12536;

    function createMage(saved: Record<string, unknown>, buffs: [id: number, name: string][]): World {
        const world = createWorld(
            (state) => {
                playAs(state, MAGE);
                learnSpell(state, MISSILES);
                state.bars[1] = MISSILES.id;
                state.spellCosts[MISSILES.id] = 0;
                state.spells[BARRAGE] = { id: BARRAGE, name: "Missile Barrage", rank: 1, icon: 1 };
                state.spells[CLEARCASTING] = { id: CLEARCASTING, name: "Clearcasting", rank: 1, icon: 1 };
            },
            { shouldUseProcRules: true, ...saved },
        );
        for (const [id, name] of buffs) world.state.auras.push(world.makeAura(name, id, 15));
        world.advance(2);
        return world;
    }

    it("lights it by Missile Barrage, not by Clearcasting or its being free", () => {
        expect(createMage({}, [[BARRAGE, "Missile Barrage"]]).glowsOn(1)).toBe(1);
        expect(createMage({}, [[CLEARCASTING, "Clearcasting"]]).glowsOn(1)).toBe(0);
        expect(createMage({}, []).glowsOn(1)).toBe(0);
    });

    it("lights it by Clearcasting too with a rule of the player's, in the look of its group", () => {
        const saved = {
            procRules: [{ spellId: MISSILES.id, kind: "buff", value: CLEARCASTING, result: "glow", priority: 2, group: "clearcasting" }],
            spellStyles: { "proc:Arcane Missiles (clearcasting)": { glowPercent: 40 } },
        };
        expect(createMage(saved, [[CLEARCASTING, "Clearcasting"]]).glowAlphasOn(1)).toEqual([0.4]);
        // Missile Barrage first: its rule is of a lower number, the spell's own look
        expect(
            createMage(saved, [
                [BARRAGE, "Missile Barrage"],
                [CLEARCASTING, "Clearcasting"],
            ]).glowAlphasOn(1),
        ).toEqual([1]);
    });
});

describe("the paladin's built-in Righteous Fury rules", () => {
    const RIGHTEOUS_FURY: SpellDefinition = { id: 25780, name: "Righteous Fury", rank: 1, icon: 135962, isHelpful: true };

    /** A paladin with Righteous Fury on button 1, the rules on, in this group role. */
    function createTank(role: string | undefined, setUp?: (world: World) => void): World {
        const world = createWorld(
            (state) => {
                playAs(state, PALADIN);
                learnSpell(state, RIGHTEOUS_FURY);
                state.bars[1] = RIGHTEOUS_FURY.id;
                state.groupRole = role;
            },
            { shouldUseProcRules: true },
        );
        setUp?.(world);
        world.advance(1);
        return world;
    }

    function giveFury(world: World): void {
        world.state.auras.push(world.makeAura(RIGHTEOUS_FURY.name, RIGHTEOUS_FURY.id, 1800));
    }

    it("lights Righteous Fury for a tank without it", () => {
        expect(createTank("TANK").glowsOn(1)).toBe(1);
    });

    it("keeps it dark while its buff is up, and for a healer, a damage dealer or a player with no role", () => {
        expect(createTank("TANK", giveFury).glowsOn(1)).toBe(0);
        expect(createTank("HEALER").glowsOn(1)).toBe(0);
        expect(createTank("DAMAGER").glowsOn(1)).toBe(0);
        expect(createTank(undefined).glowsOn(1)).toBe(0);
    });

    it("keeps it dark in a fight that hides the buff it saw before", () => {
        const world = createTank("TANK", giveFury);
        world.state.isInCombat = true;
        world.state.areAurasHidden = true;
        world.advance(1);
        expect(world.glowsOn(1)).toBe(0);
    });

    it("can be switched off by its rule", () => {
        const world = createWorld(
            (state) => {
                playAs(state, PALADIN);
                learnSpell(state, RIGHTEOUS_FURY);
                state.bars[1] = RIGHTEOUS_FURY.id;
                state.groupRole = "TANK";
            },
            { shouldUseProcRules: true, disabledProcRules: { "25780:myRole:1": true } },
        );
        world.advance(1);
        expect(world.glowsOn(1)).toBe(0);
    });
});

describe("the proc rules on the talent tree", () => {
    const RIGHTEOUS_FURY: SpellDefinition = { id: 25780, name: "Righteous Fury", rank: 1, icon: 135962, isHelpful: true };
    const AS_PROTECTION = [0, 31, 5];

    /** A paladin with these points in its three trees, Holy Strike on button 1 and Righteous Fury on 2, in this role. */
    function createSpecced(talentPoints: number[], saved: Record<string, unknown> = {}, role?: string): World {
        const world = createWorld(
            (state) => {
                playAs(state, PALADIN);
                learnSpell(state, HOLY_STRIKE);
                learnSpell(state, RIGHTEOUS_FURY);
                state.bars[1] = HOLY_STRIKE.id;
                state.bars[2] = RIGHTEOUS_FURY.id;
                state.talentPoints = talentPoints;
                state.talentTreeNames = ["Holy", "Protection", "Retribution"];
                state.groupRole = role;
            },
            { shouldUseProcRules: true, ...saved },
        );
        world.advance(1);
        return world;
    }

    it("lights Holy Strike while the tree it asks for has the most points, not another, nor with none spent", () => {
        const asProtection = { procRules: [{ spellId: HOLY_STRIKE.id, kind: "myTree", value: 2, result: "glow", priority: 1 }] };
        expect(createSpecced(AS_PROTECTION, asProtection).glowsOn(1)).toBe(1);
        expect(createSpecced([31, 5, 0], asProtection).glowsOn(1)).toBe(0);
        expect(createSpecced([], asProtection).glowsOn(1)).toBe(0);
    });

    it("lights Righteous Fury for a Protection paladin with no role, as for a tank of any tree", () => {
        expect(createSpecced(AS_PROTECTION).glowsOn(2)).toBe(1);
        expect(createSpecced([31, 0, 5]).glowsOn(2)).toBe(0);
        expect(createSpecced([0, 5, 31]).glowsOn(2)).toBe(0);
        expect(createSpecced([0, 5, 31], {}, "TANK").glowsOn(2)).toBe(1);
        // Its tree's rule can be switched off on its own
        expect(createSpecced(AS_PROTECTION, { disabledProcRules: { "25780:myTree:2": true } }).glowsOn(2)).toBe(0);
    });

    it("keeps Righteous Fury dark for a Protection paladin with the buff up", () => {
        const world = createSpecced(AS_PROTECTION);
        world.state.auras.push(world.makeAura(RIGHTEOUS_FURY.name, RIGHTEOUS_FURY.id, 1800));
        world.advance(1);
        expect(world.glowsOn(2)).toBe(0);
    });

    it("names the trees as the client does, or by their place where it names none", () => {
        const world = createWorld((state) => playAs(state, PALADIN), { shouldUseProcRules: true });
        world.advance(1);
        toggleTable();
        showTab(world, "Proc rules");
        const isShown = (frame: FakeFrame | undefined): boolean => frame === undefined || (frame.isShown && isShown(frame.parent));
        const addRow = world.frames.find((frame) => isShown(frame) && frame.fontStrings.some((text) => text.text === "Add a rule"))!;
        const [conditionButton] = world.frames.filter((frame) => frame.parent === addRow && frame.frameType === "Button");
        expect(
            world
                .openMenu(conditionButton!)
                .map((choice) => choice.label)
                .slice(-3),
        ).toEqual(["My talent tree: Tree 1", "My talent tree: Tree 2", "My talent tree: Tree 3"]);
    });

    it("offers the class's own trees in the add row, and its rule says the tree", () => {
        const world = createSpecced(AS_PROTECTION);
        toggleTable();
        showTab(world, "Proc rules");
        const isShown = (frame: FakeFrame | undefined): boolean => frame === undefined || (frame.isShown && isShown(frame.parent));
        const findFrameOf = (words: string) =>
            world.frames.find((frame) => isShown(frame) && frame.fontStrings.some((text) => text.text === words));
        const addRow = findFrameOf("Add a rule")!;
        const [spell] = world.frames.filter((frame) => frame.parent === addRow && frame.frameType === "EditBox");
        const [conditionButton, , addButton] = world.frames.filter((frame) => frame.parent === addRow && frame.frameType === "Button");
        const labels = world.openMenu(conditionButton!).map((choice) => choice.label);
        expect(labels.slice(-3)).toEqual(["My talent tree: Holy", "My talent tree: Protection", "My talent tree: Retribution"]);
        world.pickFromMenu(conditionButton!, "My talent tree: Retribution");
        spell!.text = String(HOLY_STRIKE.id);
        addButton!.scripts.OnClick!(addButton!);
        const added = (world.getSavedSettings()!.procRules as { kind: string; value: number }[])[0]!;
        expect([added.kind, added.value]).toEqual(["myTree", 3]);
        expect(findFrameOf("My talent tree: Retribution") !== undefined).toBe(true);
    });
});

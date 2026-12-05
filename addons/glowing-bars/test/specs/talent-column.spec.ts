// The table's Talent column (Advanced view): a row glows only while the tree it names has the most of the player's talent
// points; Any, the default, always. The list names each tree as the client does, the narrow button cuts a long name short.
// Righteous Fury's row is on and Protection's by default (it glows for a tank's tree), which Reset brings back.
import {
    createRandom,
    createWorld,
    describe,
    expect,
    FORTITUDE,
    it,
    learnSpell,
    PALADIN,
    playAs,
    PRIEST,
    reloadWorld,
    type FakeFrame,
    type SpellDefinition,
    type World,
} from "@wowkit/test-kit";
import { findRow, showTab, toggleTable } from "./table.helpers";

const POWER_WORD_FORTITUDE = "Power Word: Fortitude";

const RIGHTEOUS_FURY: SpellDefinition = { id: 25780, name: "Righteous Fury", rank: 1, icon: 135962, isHelpful: true };
const UNSEALED_WRATH: SpellDefinition = { id: 1311703, name: "Unsealed Wrath", rank: 0, icon: 135959, isHelpful: true };
const SHADOW = [0, 5, 31];
const PROTECTION = [5, 31, 0];

/** A priest missing Fortitude (button 1), with these points in the three trees, named as the client names them. */
function createPriest(talentPoints: number[], saved: Record<string, unknown> = {}): World {
    const world = createWorld((state) => {
        playAs(state, PRIEST);
        learnSpell(state, FORTITUDE);
        state.bars[1] = FORTITUDE.id;
        state.talentPoints = talentPoints;
        state.talentTreeNames = ["Discipline", "Holy", "Shadow"];
    }, saved);
    world.advance(1);
    return world;
}

/** A paladin with Righteous Fury on button 1 and these points. */
function createPaladin(talentPoints: number[], saved: Record<string, unknown> = {}): World {
    const world = createWorld((state) => {
        playAs(state, PALADIN);
        learnSpell(state, RIGHTEOUS_FURY);
        state.bars[1] = RIGHTEOUS_FURY.id;
        state.talentPoints = talentPoints;
        state.talentTreeNames = ["Holy", "Protection", "Retribution"];
    }, saved);
    world.advance(1);
    return world;
}

/** The Talent button of a row of the open table, by the words it shows. */
function findTalentButton(world: World, label: string, text: string): FakeFrame | undefined {
    const row = findRow(world, label).swatch.parent;
    return world.frames.find((frame) => frame.parent === row && frame.text === text && frame.isShown);
}

describe("a row's Talent", () => {
    it("lets it glow only while its tree has the most points; Any always, also with none spent", () => {
        const asShadow = { styles: { missingBuff: { talentTree: 3 } } };
        expect(createPriest(SHADOW, asShadow).glowsOn(1)).toBe(1);
        expect(createPriest([31, 5, 0], asShadow).glowsOn(1)).toBe(0);
        expect(createPriest([], asShadow).glowsOn(1)).toBe(0);
        expect(createPriest([]).glowsOn(1)).toBe(1);
    });

    it("follows a change of talents at once", () => {
        const world = createPriest(SHADOW, { styles: { missingBuff: { talentTree: 3 } } });
        world.state.talentPoints = [31, 5, 0];
        world.fire("CHARACTER_POINTS_CHANGED");
        world.advance(1);
        expect(world.glowsOn(1)).toBe(0);
    });

    it("keeps a rule of the proc rules on a buff's stacks to its tree too", () => {
        const lit = (talentPoints: number[]) => {
            const world = createWorld(
                (state) => {
                    playAs(state, PALADIN);
                    learnSpell(state, UNSEALED_WRATH);
                    state.bars[1] = UNSEALED_WRATH.id;
                    state.talentPoints = talentPoints;
                    state.auras.push({ name: UNSEALED_WRATH.name, spellId: UNSEALED_WRATH.id, expirationTime: 1015, stacks: 3 });
                },
                { shouldUseProcRules: true, isCooldownManagerSetUp: true, styles: { proc: { glowOn: "both", talentTree: 3 } } },
            );
            world.advance(1);
            return world.glowsOn(1);
        };
        expect(lit([0, 5, 31])).toBe(1);
        expect(lit([31, 5, 0])).toBe(0);
    });
});

describe("Righteous Fury's Talent", () => {
    it("is on and Protection by default: it glows for that tree alone", () => {
        expect(createPaladin(PROTECTION).glowsOn(1) > 0).toBe(true);
        expect(createPaladin([31, 5, 0]).glowsOn(1)).toBe(0);
        expect(createPaladin([0, 5, 31]).glowsOn(1)).toBe(0);
    });

    it("is the Buffs tab's alone: switched off there, no proc rule lights it, not even for a tank", () => {
        const world = createPaladin(PROTECTION, { shouldUseProcRules: true, enabledBuffs: { RighteousFury: false } });
        world.state.groupRole = "TANK";
        world.fire("PLAYER_ROLES_ASSIGNED");
        world.advance(1);
        expect(world.glowsOn(1)).toBe(0);
    });

    it("shows its tree cut short, and a change of it brings Reset, which gives Protection back", () => {
        const world = createPaladin([31, 5, 0], { isTableAdvanced: true });
        toggleTable();
        showTab(world, "Buffs");
        const button = findTalentButton(world, RIGHTEOUS_FURY.name, "Protect.")!;
        expect(world.openMenu(button).map((choice) => choice.label)).toEqual(["Any", "Holy", "Protection", "Retribution"]);
        world.pickFromMenu(button, "Any");
        world.advance(1);
        expect(world.glowsOn(1) > 0).toBe(true);
        const reset = findRow(world, RIGHTEOUS_FURY.name).reset;
        expect(reset.isShown).toBe(true);
        reset.scripts.OnClick!(reset);
        world.advance(1);
        expect(world.glowsOn(1)).toBe(0);
        expect(findTalentButton(world, RIGHTEOUS_FURY.name, "Protect.") !== undefined).toBe(true);
    });
});

describe("the Talent column of the table", () => {
    it("cuts a long name in whole letters, in any language: a letter of another alphabet is more than one byte", () => {
        const world = createWorld(
            (state) => {
                playAs(state, PALADIN);
                learnSpell(state, RIGHTEOUS_FURY);
                state.bars[1] = RIGHTEOUS_FURY.id;
                state.talentTreeNames = ["Свет", "Защита", "Воздаяние"];
            },
            { isTableAdvanced: true, spellStyles: { "missingBuff:Righteous Fury": { talentTree: 3 } } },
        );
        world.advance(1);
        toggleTable();
        showTab(world, "Buffs");
        expect(findTalentButton(world, RIGHTEOUS_FURY.name, "Воздаян.") !== undefined).toBe(true);
        // A short one stays whole
        world.pickFromMenu(findTalentButton(world, RIGHTEOUS_FURY.name, "Воздаян.")!, "Защита");
        expect(findTalentButton(world, RIGHTEOUS_FURY.name, "Защита") !== undefined).toBe(true);
    });

    it("keeps nothing when Any, the default, is picked: no Reset comes", () => {
        const world = createPriest(SHADOW, { isTableAdvanced: true });
        toggleTable();
        showTab(world, "Buffs");
        world.pickFromMenu(findTalentButton(world, POWER_WORD_FORTITUDE, "Any")!, "Any");
        expect(world.getSavedSettings()?.spellStyles).toEqual({});
        expect(findRow(world, POWER_WORD_FORTITUDE).reset.isShown).toBe(false);
    });

    it("keeps a tree picked through a /reload", () => {
        const world = createPriest(SHADOW, { isTableAdvanced: true });
        toggleTable();
        showTab(world, "Buffs");
        world.pickFromMenu(findTalentButton(world, POWER_WORD_FORTITUDE, "Any")!, "Holy");
        const reloaded = reloadWorld(world);
        reloaded.advance(1);
        expect(reloaded.glowsOn(1)).toBe(0);
        expect(Object.values(reloaded.getSavedSettings()?.spellStyles as Record<string, { talentTree?: number }>)[0]?.talentTree).toBe(2);
    });
});

/** The choices of the priest's Talent column, in the list's order. */
const PICKS = ["Any", "Discipline", "Holy", "Shadow"];

/** The Talent button of the Fortitude row, whatever it shows (a long name cut short). */
function findFortitudeTalent(world: World): FakeFrame {
    const row = findRow(world, POWER_WORD_FORTITUDE).swatch.parent;
    const texts = ["Any", "Discipl.", "Holy", "Shadow"];
    return world.frames.find((frame) => frame.parent === row && frame.isShown && texts.includes(frame.text ?? ""))!;
}

describe("a row's Talent, by brute force", () => {
    it("glows exactly while its tree has the most points, through random talents and picks changed as it runs", () => {
        const wrong: string[] = [];
        for (let seed = 1; seed <= 12 && wrong.length < 5; seed++) {
            const random = createRandom(seed * 982451653);
            const world = createPriest([], { isTableAdvanced: true });
            toggleTable();
            showTab(world, "Buffs");
            const steps: string[] = [];
            let pick = 0;
            let main = 0;
            for (let step = 0; step < 25 && wrong.length < 5; step++) {
                if (random.isChance(0.4)) {
                    pick = random.pickIndex(4);
                    world.pickFromMenu(findFortitudeTalent(world), PICKS[pick]!);
                    steps.push(`pick ${pick}`);
                } else {
                    main = random.pickIndex(4);
                    world.state.talentPoints =
                        main === 0 ? [] : [1, 2, 3].map((tree) => (tree === main ? 31 : tree === (main % 3) + 1 ? 10 : 0));
                    world.fire("CHARACTER_POINTS_CHANGED");
                    steps.push(`tree ${main}`);
                }
                world.state.talentTreeNames = ["Discipline", "Holy", "Shadow"];
                world.advance(1);
                const want = pick === 0 || pick === main ? 1 : 0;
                if (world.glowsOn(1) !== want) wrong.push(`#${seed}: ${steps.join(", ")} -> ${world.glowsOn(1)}, want ${want}`);
            }
        }
        expect(`${wrong.length} wrong: ${wrong.join(" | ")}`).toBe("0 wrong: ");
    });
});

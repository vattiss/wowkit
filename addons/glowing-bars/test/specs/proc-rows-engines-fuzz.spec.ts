// The old engine of the procs (the beta switch off) and the proc rows (on) by fuzzing: two characters of a class with the
// same spells on the same buttons meet the same random changes, one after the other (a spell usable or not, a proc's buff, a spell turning
// instant or free, the target's creature type, a fight hiding the auras); after each, every button glows the same in both.
// One answer differs on purpose: Lightning Bolt's Clearcasting backup row lights it when it is free, which the old engine
// never did. Each case is played from its seed: a failure names it, to be played again.
import {
    createRandom,
    createWorld,
    describe,
    expect,
    it,
    learnSpell,
    playAs,
    targetEnemy,
    HUNTER,
    MAGE,
    PALADIN,
    ROGUE,
    SHAMAN,
    WARRIOR,
    type CharacterClass,
    type Random,
    type SpellDefinition,
    type World,
} from "@wowkit/test-kit";

const WARLOCK: CharacterClass = { name: "Warlock", token: "WARLOCK", id: 9 };
const CASES = 25;
const STEPS = 14;
const CAST_TIME_MS = 2000;
const COST = 100;
const UNDEAD = 6;
const DEMON = 3;
const BEAST = 1;
const LIGHTNING_BOLT = 403;
const ELEMENTAL_FOCUS = 16246;
/** The shaman is an elemental: Elemental Focus is that tree's, and its rows of Clearcasting glow for it alone. */
const ELEMENTAL_POINTS = [31, 5, 0];

/** A spell on a button, as the game knows it. */
function describeSpell(id: number, name: string, castTimeMs = 0): SpellDefinition {
    return { id, name, rank: 1, icon: 1, maxRange: 30, isHarmful: true, castTimeMs };
}

interface ClassCase {
    playable: CharacterClass;
    spells: SpellDefinition[];
    /** The buffs of the class's procs, by ID and name. */
    buffs: [number, string][];
}

const CLASSES: ClassCase[] = [
    { playable: HUNTER, spells: [describeSpell(19306, "Counterattack"), describeSpell(1495, "Mongoose Bite")], buffs: [] },
    { playable: ROGUE, spells: [describeSpell(14251, "Riposte")], buffs: [] },
    {
        playable: WARRIOR,
        spells: [
            describeSpell(7384, "Overpower"),
            describeSpell(6572, "Revenge"),
            describeSpell(5308, "Execute"),
            describeSpell(402927, "Victory Rush"),
        ],
        buffs: [],
    },
    { playable: PALADIN, spells: [describeSpell(24275, "Hammer of Wrath"), describeSpell(879, "Exorcism")], buffs: [] },
    { playable: MAGE, spells: [describeSpell(5143, "Arcane Missiles", CAST_TIME_MS)], buffs: [[400588, "Missile Barrage"]] },
    { playable: WARLOCK, spells: [describeSpell(686, "Shadow Bolt", CAST_TIME_MS)], buffs: [[17941, "Shadow Trance"]] },
    {
        playable: SHAMAN,
        spells: [describeSpell(LIGHTNING_BOLT, "Lightning Bolt", CAST_TIME_MS)],
        buffs: [[ELEMENTAL_FOCUS, "Clearcasting"]],
    },
];

function createCharacter(classCase: ClassCase, shouldUseProcRules: boolean): World {
    const world = createWorld(
        (state) => {
            playAs(state, classCase.playable);
            classCase.spells.forEach((spell, index) => {
                learnSpell(state, { ...spell });
                state.bars[index + 1] = spell.id;
                state.spellCosts[spell.id] = COST;
            });
            for (const [id, name] of classCase.buffs) state.spells[id] = { id, name, rank: 1, icon: 1, isHelpful: true };
            if (classCase.playable === SHAMAN) state.talentPoints = ELEMENTAL_POINTS;
        },
        { shouldUseProcRules },
    );
    world.advance(1);
    return world;
}

/** No target, for the target's change. */
const NO_TARGET = 0;

interface Change {
    name: string;
    make: (this: void, world: World, spell: SpellDefinition, classCase: ClassCase, random: Random) => void;
}

/** The changes a step picks from, each made in the character's game. */
const CHANGES: Change[] = [
    {
        name: "usable",
        make: (world, spell) => (world.state.unusableSpells[spell.id] = world.state.unusableSpells[spell.id] ? undefined : true),
    },
    {
        name: "instant",
        make: (world, spell) =>
            (world.state.spells[spell.id]!.castTimeMs = world.state.spells[spell.id]!.castTimeMs === 0 ? CAST_TIME_MS : 0),
    },
    { name: "free", make: (world, spell) => (world.state.spellCosts[spell.id] = world.state.spellCosts[spell.id] === 0 ? COST : 0) },
    {
        name: "buff",
        make: (world, _spell, classCase) => {
            const buff = classCase.buffs[0];
            if (buff === undefined) return;
            const index = world.state.auras.findIndex((aura) => aura.spellId === buff[0]);
            if (index >= 0) world.state.auras.splice(index, 1);
            else world.state.auras.push(world.makeAura(buff[1], buff[0], 30));
            world.fire("UNIT_AURA", "player");
        },
    },
    {
        name: "target",
        make: (world, _spell, _classCase, random) => {
            const creatureTypeId = random.pickOne([UNDEAD, DEMON, BEAST, NO_TARGET]);
            if (creatureTypeId === NO_TARGET) world.state.target = undefined;
            else targetEnemy(world.state, { creatureTypeId });
            world.fire("PLAYER_TARGET_CHANGED");
        },
    },
    {
        name: "fight",
        make: (world) => {
            const state = world.state;
            state.isInCombat = !state.isInCombat;
            state.areAurasHidden = state.isInCombat;
            world.fire(state.isInCombat ? "PLAYER_REGEN_DISABLED" : "PLAYER_REGEN_ENABLED");
        },
    },
];

/** One random change; its name and spell, for a failure to tell. */
function makeChange(random: Random, classCase: ClassCase, world: World): string {
    const spell = random.pickOne(classCase.spells);
    const change = random.pickOne(CHANGES);
    change.make(world, spell, classCase, random);
    return `${change.name} (${spell.name})`;
}

/** Is it the difference on purpose: Lightning Bolt free, not instant, with no Clearcasting the game shows? */
function isFreeBoltCase(world: World, spellId: number): boolean {
    if (spellId !== LIGHTNING_BOLT) return false;
    const state = world.state;
    const isBuffShown = !state.areAurasHidden && state.auras.some((aura) => aura.spellId === ELEMENTAL_FOCUS);
    return state.spellCosts[spellId] === 0 && state.spells[spellId]!.castTimeMs !== 0 && !isBuffShown;
}

interface Look {
    label: string;
    glows: number;
    isFreeBolt: boolean;
}

/** A case played by one engine (the game is one at a time): what each button shows after each change. */
function playCase(classCase: ClassCase, seed: number, shouldUseProcRules: boolean): Look[] {
    const random = createRandom(seed * 7919 + classCase.playable.id);
    const world = createCharacter(classCase, shouldUseProcRules);
    const changes: string[] = [];
    const looks: Look[] = [];
    for (let step = 1; step <= STEPS; step++) {
        changes.push(makeChange(random, classCase, world));
        world.advance(1);
        classCase.spells.forEach((spell, index) => {
            const label = `seed ${seed}, after ${changes.join(", ")}: ${spell.name}`;
            looks.push({ label, glows: world.glowsOn(index + 1), isFreeBolt: isFreeBoltCase(world, spell.id) });
        });
    }
    return looks;
}

describe("the old engine and the proc rows, by fuzzing", () => {
    for (const classCase of CLASSES) {
        it(`light the same buttons for a ${classCase.playable.name}`, () => {
            for (let seed = 1; seed <= CASES; seed++) {
                const old = playCase(classCase, seed, false);
                const rows = playCase(classCase, seed, true);
                rows.forEach((look, index) => {
                    const expected = look.isFreeBolt ? 1 : old[index]!.glows;
                    expect(`${look.label}: ${look.glows}`).toBe(`${look.label}: ${expected}`);
                });
            }
        });
    }
});

// The addon's own proc rules, one class at a time: what the built-in procs did, as rules (see proc-rules.interface.ts). The
// player can switch each off, and add rules of their own beside them.
import { Hunter, Mage, Paladin, Rogue, Shaman, Warlock, Warrior } from "@wowkit/wow-data";
import type { BuiltInProcRule, ProcConditionType } from "./proc-rules.interface";

/** The creature types of the game, by their IDs (UnitCreatureType's second answer): the same in every client language. */
export const CREATURE_TYPES = {
    Beast: 1,
    Dragonkin: 2,
    Demon: 3,
    Elemental: 4,
    Giant: 5,
    Undead: 6,
    Humanoid: 7,
    Mechanical: 9,
};

/** The roles a rule can ask for, as saved in its value, and the word UnitGroupRolesAssigned answers for each. */
export const GROUP_ROLES = {
    Tank: 1,
    Healer: 2,
    Damage: 3,
};
export const GROUP_ROLE_TOKENS: { [role: number]: string } = {
    [GROUP_ROLES.Tank]: "TANK",
    [GROUP_ROLES.Healer]: "HEALER",
    [GROUP_ROLES.Damage]: "DAMAGER",
};

/**
 * The groups of the built-in rules, each a row of its own on the Procs tab with its look and switch. A spell told two ways
 * (Shadow Bolt) has a group for its buff's icon in the Cooldown Manager and one for the backup check where it has no say, so
 * the player sees which way lit it; a proc of a spell with another proc too (Lightning Bolt) is named by its buff. A rule
 * with no CDM way at all (Revenge after a dodge, Maelstrom Weapon) needs no group.
 */
export const BUILT_IN_GROUPS = {
    cdm: "CDM",
    backup: "backup",
    clearcasting: "Clearcasting",
    clearcastingBackup: "Clearcasting backup",
    lowHealth: "low health",
    /** Evocation at low mana: named, so its switch is not the Evocation cooldown's on the Cooldowns tab. */
    lowMana: "low mana",
    /** Fire Blast below 3 stacks of Heating Up: named, so its switch is not that of a Fire Blast row of the player's. */
    heatingUp: "Heating Up",
    defensiveStance: "Defensive Stance",
    /** Unsealed Wrath's rule has no group: its row is named by its condition (see findGlowOnlyGroup). */
    unsealedWrathStacks: "3 stacks",
};

/** Lightning Bolt's groups of Elemental Focus's Clearcasting: their rows glow for an elemental by default (see GROUP_STYLE_DEFAULTS). */
export const CLEARCASTING_GROUPS = [BUILT_IN_GROUPS.clearcasting, BUILT_IN_GROUPS.clearcastingBackup];

/** A rule that lights its spell, asked first, with no group. */
function describeGlow(spellId: number, kind: ProcConditionType, value?: number): BuiltInProcRule {
    return { spellId, kind, value, result: "glow", priority: 1 };
}

/** Usable by the game's word, in its own stance, and after a block, a dodge or a parry in any (Forever hides the log). */
const REVENGE: BuiltInProcRule[] = [
    describeGlow(Warrior.Revenge, "usable"),
    describeGlow(Warrior.Revenge, "afterBlock"),
    describeGlow(Warrior.Revenge, "afterDodge"),
    describeGlow(Warrior.Revenge, "afterParry"),
];

/** Exorcism hits only undead and demons: where the game hides the target's type, its range check tells. */
const EXORCISM: BuiltInProcRule[] = [CREATURE_TYPES.Undead, CREATURE_TYPES.Demon].map((creatureType) => ({
    ...describeGlow(Paladin.Exorcism, "targetType", creatureType),
    isRangeFallback: true,
}));

/**
 * Missile Barrage's proc, by its buff only (its aura, or in a fight its icon in the Cooldown Manager): Clearcasting makes
 * Arcane Missiles free too, as every other spell, and in a fight the game may hide which of them did. A rule on Clearcasting
 * is the player's to add.
 */
const ARCANE_MISSILES: BuiltInProcRule[] = [describeGlow(Mage.ArcaneMissiles, "buff", Mage.MissileBarrage)];

/**
 * Lightning Bolt: instant with 5 stacks of Maelstrom Weapon only (its icon shows at any number, so no buff tells), and cheap
 * with Elemental Focus's Clearcasting, by its buff; where the Cooldown Manager has no say, by its being free. The rows of
 * Clearcasting are an elemental's by their Talent, which the player may change: an enhancement shaman may take the talent too.
 */
const LIGHTNING_BOLT: BuiltInProcRule[] = [
    describeGlow(Shaman.LightningBolt, "instant"),
    { ...describeGlow(Shaman.LightningBolt, "buff", Shaman.ElementalFocusClearcasting), group: BUILT_IN_GROUPS.clearcasting },
    { spellId: Shaman.LightningBolt, kind: "free", result: "glow", priority: 2, group: BUILT_IN_GROUPS.clearcastingBackup },
];

/** The two built-in rules on the health: each with a row of its own on the Procs tab. */
const EXECUTE_HEALTH_RULE: BuiltInProcRule = {
    ...describeGlow(Warrior.Execute, "targetHealth", 20),
    group: BUILT_IN_GROUPS.defensiveStance,
};
const BULWARK_HEALTH_RULE: BuiltInProcRule = {
    ...describeGlow(Paladin.TemplarsBulwark, "myHealth", 10),
    group: BUILT_IN_GROUPS.lowHealth,
};

/**
 * Unsealed Wrath at its most stacks, 3: its own icon in the Cooldown Manager glows (a Seal swap spends them). In a fight the
 * game hides the number, and only lets the glow through at 3 (see HiddenRulesService).
 */
const UNSEALED_WRATH: BuiltInProcRule = { ...describeGlow(Paladin.UnsealedWrath, "buffStacks", Paladin.UnsealedWrath), stacks: 3 };

export const BUILT_IN_PROC_RULES: { [classToken: string]: BuiltInProcRule[] | undefined } = {
    HUNTER: [describeGlow(Hunter.Counterattack, "usable"), describeGlow(Hunter.MongooseBite, "usable")],
    MAGE: ARCANE_MISSILES,
    PALADIN: [describeGlow(Paladin.HammerOfWrath, "usable"), ...EXORCISM, BULWARK_HEALTH_RULE, UNSEALED_WRATH],
    ROGUE: [describeGlow(Rogue.Riposte, "usable")],
    SHAMAN: LIGHTNING_BOLT,
    WARLOCK: [
        { ...describeGlow(Warlock.ShadowBolt, "buff", Warlock.ShadowTrance), group: BUILT_IN_GROUPS.cdm },
        { spellId: Warlock.ShadowBolt, kind: "instant", result: "glow", priority: 2, group: BUILT_IN_GROUPS.backup },
    ],
    WARRIOR: [
        describeGlow(Warrior.Overpower, "usable"),
        describeGlow(Warrior.Overpower, "targetDodged"),
        ...REVENGE,
        describeGlow(Warrior.Execute, "usable"),
        EXECUTE_HEALTH_RULE,
        describeGlow(Warrior.VictoryRush, "usable"),
    ],
};

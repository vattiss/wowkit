// The addon's own proc rows, one class at a time: what the built-in proc rules do, as rows (see proc-rows.interface.ts),
// in the same order. Each has a stable ID, which the player's changes are kept by. A row of no name keeps the look and
// switch of the spell's row on the Procs tab; a named one those of the old rules' group of that name (BUILT_IN_GROUPS).
import { getItemButtonKey } from "@wowkit/wow";
import { Healthstones, Hunter, Mage, ManaGems, Paladin, Rogue, Shaman, Warlock, Warrior } from "@wowkit/wow-data";
import { DEFENSIVE_EXECUTE_ROW, findLowHealthRow } from "../settings/style-defaults.constants";
import { BUILT_IN_GROUPS, CREATURE_TYPES } from "./proc-rules.constants";
import type { ProcConditionType } from "./proc-rules.interface";
import type { ProcCondition, ProcRow, ProcRuleSet } from "./proc-rows.interface";

/** The spells that hit only some creature types: where the game hides the target's type, their range check tells. */
export const RANGE_FALLBACK_SPELLS: number[] = [Paladin.Exorcism];

const BULWARK_ROW = "PALADIN.templarsBulwark";
const EVOCATION_ROW = "MAGE.evocation";
const FIRE_BLAST_ROW = "MAGE.fireBlast";

const EXECUTE_DEFENSIVE_ROW = "WARRIOR.executeDefensive";

/**
 * The built-in rows with a row of their own in the table, not their spell's or a group's: their look and switch stay where
 * the services before the rows kept them.
 */
export const OWN_LOOK_ROWS: { [rowId: string]: number | undefined } = {
    [BULWARK_ROW]: findLowHealthRow(Paladin.TemplarsBulwark),
    [EXECUTE_DEFENSIVE_ROW]: DEFENSIVE_EXECUTE_ROW,
};

function checkFor(conditionType: ProcConditionType, value?: number): ProcCondition {
    return { type: conditionType, value };
}

/** A rule set of these conditions, all of them to hold. */
function matchAll(...conditions: ProcCondition[]): ProcRuleSet {
    return { conditions };
}

/** A row lit by any of its rule sets. */
function describeRow(id: string, spellId: number, ruleSets: ProcRuleSet[], name?: string): ProcRow {
    return { id, spellId, name, ruleSets };
}

/**
 * A built-in row on an item: its button key, and the item (see proc-rows.interface.ts). Named, so its switch is its own, not
 * that of the item's Low stock row or of a row of the player's on it.
 */
function describeItemRow(id: string, itemId: number, ruleSets: ProcRuleSet[], name: string): ProcRow {
    return { id, spellId: getItemButtonKey(itemId), itemId, name, ruleSets };
}

/** A row lit while the game says its spell can be cast. */
function describeUsable(id: string, spellId: number): ProcRow {
    return describeRow(id, spellId, [matchAll(checkFor("usable"))]);
}

/**
 * Lightning Bolt: instant with 5 stacks of Maelstrom Weapon (its icon shows at any number, so no buff tells), and cheap with
 * Elemental Focus's Clearcasting, by its buff or, where the Cooldown Manager has no say, by its being free.
 */
const LIGHTNING_BOLT: ProcRow[] = [
    describeRow("SHAMAN.lightningBolt", Shaman.LightningBolt, [matchAll(checkFor("instant"))]),
    describeRow(
        "SHAMAN.lightningBoltClearcasting",
        Shaman.LightningBolt,
        [matchAll(checkFor("buff", Shaman.ElementalFocusClearcasting))],
        BUILT_IN_GROUPS.clearcasting,
    ),
    describeRow(
        "SHAMAN.lightningBoltClearcastingBackup",
        Shaman.LightningBolt,
        [matchAll(checkFor("free"))],
        BUILT_IN_GROUPS.clearcastingBackup,
    ),
];

/** Shadow Trance by its buff (or its icon in the Cooldown Manager), else by the bolt being instant: a row for each way. */
const SHADOW_BOLT: ProcRow[] = [
    describeRow("WARLOCK.shadowBoltCdm", Warlock.ShadowBolt, [matchAll(checkFor("buff", Warlock.ShadowTrance))], BUILT_IN_GROUPS.cdm),
    describeRow("WARLOCK.shadowBoltBackup", Warlock.ShadowBolt, [matchAll(checkFor("instant"))], BUILT_IN_GROUPS.backup),
];

const WARRIOR_ROWS: ProcRow[] = [
    describeRow("WARRIOR.overpower", Warrior.Overpower, [matchAll(checkFor("usable")), matchAll(checkFor("targetDodged"))]),
    // Usable by the game's word in its own stance, and after a block, a dodge or a parry in any (Forever hides the log)
    describeRow("WARRIOR.revenge", Warrior.Revenge, [
        matchAll(checkFor("usable")),
        matchAll(checkFor("afterBlock")),
        matchAll(checkFor("afterDodge")),
        matchAll(checkFor("afterParry")),
    ]),
    describeUsable("WARRIOR.execute", Warrior.Execute),
    // The game calls Execute unusable in Defensive Stance whatever the target's health: in a fight only it compares that
    describeRow(
        EXECUTE_DEFENSIVE_ROW,
        Warrior.Execute,
        [matchAll(checkFor("targetHealth", 20), checkFor("myStance", Warrior.DefensiveStance))],
        BUILT_IN_GROUPS.defensiveStance,
    ),
    describeUsable("WARRIOR.victoryRush", Warrior.VictoryRush),
];

const PALADIN_ROWS: ProcRow[] = [
    describeUsable("PALADIN.hammerOfWrath", Paladin.HammerOfWrath),
    // Exorcism hits only undead and demons (see RANGE_FALLBACK_SPELLS)
    describeRow("PALADIN.exorcism", Paladin.Exorcism, [
        matchAll(checkFor("targetType", CREATURE_TYPES.Undead)),
        matchAll(checkFor("targetType", CREATURE_TYPES.Demon)),
    ]),
    describeRow(BULWARK_ROW, Paladin.TemplarsBulwark, [matchAll(checkFor("myHealth", 10))], BUILT_IN_GROUPS.lowHealth),
    // At its most stacks, 3: a Seal swap spends them; in a fight only the game compares the number
    describeRow(
        "PALADIN.unsealedWrath",
        Paladin.UnsealedWrath,
        [matchAll({ type: "buffStacks", value: Paladin.UnsealedWrath, stacks: 3 })],
        BUILT_IN_GROUPS.unsealedWrathStacks,
    ),
];

/** A mage's mana gems at low mana, a row a gem: before Evocation's 30%, which they spare. */
const MANA_GEM_ROWS: ProcRow[] = (
    [
        ["MAGE.manaAgate", ManaGems.Agate],
        ["MAGE.manaJade", ManaGems.Jade],
        ["MAGE.manaCitrine", ManaGems.Citrine],
        ["MAGE.manaRuby", ManaGems.Ruby],
    ] as const
).map(([id, itemId]) => describeItemRow(id, itemId, [matchAll(checkFor("myMana", 40))], BUILT_IN_GROUPS.lowMana));

export const BUILT_IN_PROC_ROWS: { [classToken: string]: ProcRow[] | undefined } = {
    HUNTER: [describeUsable("HUNTER.counterattack", Hunter.Counterattack), describeUsable("HUNTER.mongooseBite", Hunter.MongooseBite)],
    // Missile Barrage only: Clearcasting makes every spell free, and in a fight the game may hide which of them did
    MAGE: [
        describeRow("MAGE.arcaneMissiles", Mage.ArcaneMissiles, [matchAll(checkFor("buff", Mage.MissileBarrage))]),
        describeRow(EVOCATION_ROW, Mage.Evocation, [matchAll(checkFor("myMana", 30))], BUILT_IN_GROUPS.lowMana),
        // In range, until Heating Up is at 3 stacks: then a Pyroblast is due, not a Fire Blast (#103)
        describeRow(
            FIRE_BLAST_ROW,
            Mage.FireBlast,
            [matchAll(checkFor("inRange"), { type: "buffStacks", value: Mage.HeatingUp, stacks: 3, isNot: true })],
            BUILT_IN_GROUPS.heatingUp,
        ),
        ...MANA_GEM_ROWS,
    ],
    PALADIN: PALADIN_ROWS,
    ROGUE: [describeUsable("ROGUE.riposte", Rogue.Riposte)],
    SHAMAN: LIGHTNING_BOLT,
    WARLOCK: SHADOW_BOLT,
    WARRIOR: WARRIOR_ROWS,
};

/** The rows of every class: a Healthstone at low health, a row each (each rank and each of Improved Healthstone's). */
export const EVERYONE_PROC_ROWS: ProcRow[] = [
    ...Healthstones.Minor,
    ...Healthstones.Lesser,
    ...Healthstones.Plain,
    ...Healthstones.Greater,
    ...Healthstones.Major,
].map((itemId) =>
    describeItemRow(
        string.format("EVERYONE.healthstone%d", itemId),
        itemId,
        [matchAll(checkFor("myHealth", 35))],
        BUILT_IN_GROUPS.lowHealth,
    ),
);

/** The class's built-in rows, and those of every class after them. */
export function listClassRows(classToken: string | undefined): ProcRow[] {
    return [...(BUILT_IN_PROC_ROWS[classToken ?? ""] ?? []), ...EVERYONE_PROC_ROWS];
}

/**
 * The built-in rows new since the rows came (4.10): on for a new player; a player with a config gets them off, offered on
 * the Suggested card, so nothing glows that didn't. A row on an item is offered while the item is in the bags.
 */
export const NEW_ROW_IDS: string[] = [EVOCATION_ROW, FIRE_BLAST_ROW, ...[...MANA_GEM_ROWS, ...EVERYONE_PROC_ROWS].map((row) => row.id)];

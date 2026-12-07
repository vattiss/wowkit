// The looks of the reminders until the player changes them: of each type, and of the few spells and proc rows that want another.
import { Paladin, Shaman, Warrior } from "@wowkit/wow-data";
import { ELEMENTAL_TREE } from "../glows/glow-cues.constants";
import { CLEARCASTING_GROUPS } from "../glows/proc-rules.constants";
import { TOTEM_ELEMENTS } from "../reminders/totems.constants";
import type { ReminderType, Style, StyleOverride } from "./settings.interface";

/** The default looks of some spells, by type and spell ID: what they want unlike the rest of their type. */
/** The row of Execute in Defensive Stance in the table: no spell has this ID, so its look and its switch are its own. */
export const DEFENSIVE_EXECUTE_ROW = -Warrior.Execute;

/**
 * The row of a last-resort defensive at low health (Templar's Bulwark): no spell has this ID either, so its look and switch
 * are its own, apart from the spell's row a proc rule may give it.
 */
export function findLowHealthRow(listId: number): number {
    return -listId;
}

export const SPELL_STYLE_DEFAULTS: { [key in ReminderType]?: { [spellId: number]: StyleOverride | undefined } } = {
    // Its row has a type of its own to tell apart from: "Proc" alone would say little
    // A last-resort defensive is no use out of a fight, eating or drinking at low health
    // Unsealed Wrath is a buff, not a button to press: its stacks glow on its own icon in the Cooldown Manager
    proc: {
        [DEFENSIVE_EXECUTE_ROW]: { messageTextChoice: "name" },
        [findLowHealthRow(Paladin.TemplarsBulwark)]: { when: "inCombat" },
        [Paladin.UnsealedWrath]: { glowOn: "icons" },
    },
    // Shield Block lasts 7 seconds: out of a fight it is no use
    // Battle Shout runs out in a fight and needs rage: asked for a little before it does
    // Righteous Fury is a tank's: it glows for Protection
    missingBuff: {
        [Warrior.ShieldBlock]: { when: "inCombat" },
        [Warrior.BattleShout]: { before: 3 },
        [Paladin.RighteousFury]: { talentTree: 2 },
    },
    // Each element in its colour: the glow itself tells which one went
    totemGone: Object.fromEntries(TOTEM_ELEMENTS.map((element) => [element.rowId, { color: element.color }])),
};

/**
 * The default looks of some rows of the proc rules' groups, by their spell and group. Elemental Focus's Clearcasting glows
 * for an elemental: an enhancement shaman may take the talent too, and sets the row's Talent to have it.
 */
export const GROUP_STYLE_DEFAULTS: { spellId: number; group: string; look: StyleOverride }[] = CLEARCASTING_GROUPS.map((group) => ({
    spellId: Shaman.LightningBolt,
    group,
    look: { talentTree: ELEMENTAL_TREE },
}));

/** The look of each type of reminder until the player changes it. The old ranks and the low reagents are a quiet hint. */
export const STYLE_DEFAULTS: { [key in ReminderType]: Style } = {
    missingBuff: {
        color: [0.2, 0.55, 1],
        glowPercent: 100,
        isMessageOn: false,
        sound: "none",
        repeat: 0,
        when: "always",
        glowTime: 0,
        animation: "circling",
        glowOn: "both",
        talentTree: 0,
        before: 0,
    },
    weaponBuff: {
        color: [1, 0.55, 0.1],
        glowPercent: 100,
        isMessageOn: false,
        sound: "none",
        repeat: 0,
        when: "always",
        glowTime: 0,
        animation: "circling",
        glowOn: "both",
        talentTree: 0,
        before: 30,
    },
    // The paladin's gold
    missingSeal: {
        color: [1, 0.85, 0.2],
        glowPercent: 100,
        isMessageOn: false,
        sound: "none",
        repeat: 0,
        when: "inCombat",
        glowTime: 0,
        animation: "circling",
        glowOn: "both",
        talentTree: 0,
        before: 1.5,
    },
    // #1AA6BF, a deep turquoise: a lighter cyan glows almost white
    missingTracking: {
        color: [0.1, 0.65, 0.75],
        glowPercent: 100,
        isMessageOn: false,
        sound: "none",
        repeat: 0,
        when: "always",
        glowTime: 0,
        animation: "circling",
        glowOn: "both",
        talentTree: 0,
    },
    // A shadowy purple, apart from the buffs and the procs: a debuff goes on the enemy, so it shows with one targeted
    missingDebuff: {
        color: [0.65, 0.3, 1],
        glowPercent: 100,
        isMessageOn: false,
        sound: "none",
        repeat: 0,
        when: "enemyTargeted",
        glowTime: 0,
        animation: "circling",
        glowOn: "both",
        talentTree: 0,
        before: 0,
    },
    // A short note as a totem goes, wherever the player is; each element has a colour of its own (its row)
    totemGone: {
        color: [1, 0.75, 0.35],
        glowPercent: 100,
        isMessageOn: false,
        sound: "none",
        repeat: 0,
        when: "always",
        glowTime: 3,
        animation: "circling",
        glowOn: "both",
        talentTree: 0,
    },
    readyCooldown: {
        color: [1, 1, 1],
        glowPercent: 100,
        isMessageOn: false,
        sound: "none",
        repeat: 0,
        when: "inCombat",
        glowTime: 3,
        animation: "circling",
        glowOn: "both",
        talentTree: 0,
    },
    // The cooldowns of between fights (a herb, a fall, a run): white as the ready ones, and anywhere, once as each is ready
    utilityCooldown: {
        color: [1, 1, 1],
        glowPercent: 100,
        isMessageOn: false,
        sound: "none",
        repeat: 0,
        when: "always",
        glowTime: 3,
        animation: "circling",
        glowOn: "both",
        talentTree: 0,
    },
    proc: {
        color: [1, 0.12, 0.08],
        glowPercent: 100,
        isMessageOn: false,
        sound: "none",
        repeat: 0,
        when: "always",
        glowTime: 0,
        animation: "circling",
        glowOn: "both",
        talentTree: 0,
    },
    oldRank: {
        color: [1, 0.85, 0.2],
        glowPercent: 50,
        isMessageOn: true,
        sound: "none",
        repeat: 0,
        when: "always",
        glowTime: 0,
        animation: "circling",
        glowOn: "both",
        talentTree: 0,
    },
    // Its message is the town's: it names the reagents to buy
    lowReagent: {
        color: [1, 0.85, 0.2],
        glowPercent: 50,
        isMessageOn: true,
        sound: "none",
        repeat: 0,
        when: "townAlert",
        glowTime: 0,
        animation: "circling",
        glowOn: "both",
        talentTree: 0,
    },
    // A quieter red than the procs'
    lowStock: {
        color: [1, 0.12, 0.08],
        glowPercent: 50,
        isMessageOn: true,
        sound: "none",
        repeat: 0,
        when: "always",
        glowTime: 0,
        animation: "circling",
        glowOn: "both",
        talentTree: 0,
    },
};

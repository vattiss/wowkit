// The debuffs a class has on the Debuffs tab from the start (the player adds more by ID), and how long the common ones
// last until one is seen on a target and its own length is learned (by its name, so every rank counts). Their lengths in the
// Forever game; one whose ranks differ has a length for each. In a fight the game hides a debuff that starts it, so the list is what counts there.
import { Hunter, Priest, Warlock, Warrior } from "@wowkit/wow-data";
import type { AddedSpellsService } from "../glows/added-spells.service";

/** The debuffs that stack, and how many stacks they glow until (any rank: by name). One not listed glows until it is on. */
export const DEBUFF_STACKS: [spellId: number, stacks: number][] = [[Warrior.SunderArmor, 5]];

/**
 * A debuff's spell (any rank: its name is what counts) and how long it lasts, in seconds; or how long each rank lasts, from
 * the first (a rank past the list lasts as the last).
 */
export const DEBUFF_SECONDS: [spellId: number, seconds: number | number[]][] = [
    [Hunter.SerpentSting, 15],
    [Hunter.HuntersMark, 120],
    [Priest.ShadowWordPain, 18],
    [Warlock.Corruption, [12, 15, 18]],
    [Warlock.CurseOfAgony, 24],
    [Warrior.Rend, [9, 12, 15, 18, 21]],
    [Warrior.SunderArmor, 30],
    // Forever's shout lasts 45 seconds (30 in Classic)
    [Warrior.DemoralizingShout, 45],
];

/** The talents that make a debuff last longer: the debuff's spell, the talent's (any rank), and the seconds each rank adds. */
export const DEBUFF_TALENTS: [spellId: number, talentId: number, secondsPerRank: number][] = [
    [Priest.ShadowWordPain, Priest.ImprovedShadowWordPain, 3],
];

/**
 * The debuffs of each class on the Debuffs tab without being added: the first damage over time of a class, to try; a
 * warrior's bleed, armor and shout debuffs.
 */
export const CLASS_DEBUFFS: { [classToken: string]: number[] | undefined } = {
    HUNTER: [Hunter.SerpentSting, Hunter.HuntersMark],
    PRIEST: [Priest.ShadowWordPain],
    WARLOCK: [Warlock.Corruption, Warlock.CurseOfAgony],
    WARRIOR: [Warrior.Rend, Warrior.SunderArmor, Warrior.DemoralizingShout],
};

/** The class's own debuffs (none for a class without). */
export function listClassDebuffs(classToken: string | undefined): number[] {
    return CLASS_DEBUFFS[classToken ?? ""] ?? [];
}

/** A debuff to remind of: the ID its row is switched by (a listed one's own), and the spell (its ID fixed by the player, if so). */
export interface DebuffEntry {
    switchId: number;
    spellId: number;
}

/** The debuffs to remind of: the class's, then the player's added ones. */
export function listDebuffs(classToken: string | undefined, addedSpells: AddedSpellsService): DebuffEntry[] {
    const listed = listClassDebuffs(classToken).map((id) => ({ switchId: id, spellId: addedSpells.getEffectiveId(id) }));
    const added = addedSpells.listAdded("missingDebuff").map((id) => ({ switchId: id, spellId: id }));
    return [...listed, ...added];
}

/** The key of a debuff's switch in the per-spell switches: its own, as its spell may have a proc row too ("debuff:589"). */
export function buildDebuffSwitchKey(switchId: number): string {
    return string.format("debuff:%d", switchId);
}

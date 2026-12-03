// Shared profile strings, round trip by fuzzing (issue #93): a priest with random settings and added spells exports its
// profile; another, with settings and spells of its own, takes the string in, into its profile or as a new one it then
// switches to, the string spread with the spaces and line breaks a chat or a forum adds. After the reload it has the
// first one's settings, its own added spells and the new ones once each, and the same string asks to change nothing.
// Each case is played from its seed: a failure names it, to be played again.
import { createRandom, describe, expect, it, type Random, reloadWorld, type World } from "@wowkit/test-kit";
import { openProfilesWindow } from "./profiles.helpers";
import { answer, exportString, importAsNew, importIntoMine, openShare, readData, readQuestion } from "./profile-share.helpers";

const CASES = 30;
/** Spells a character may have added, each as a type a spell can be added as. */
const SPELL_POOL = [
    { id: 2512, reminderType: "lowStock" },
    { id: 1297774, reminderType: "missingBuff" },
    { id: 17, reminderType: "proc" },
    { id: 17, reminderType: "readyCooldown" },
    { id: 10060, reminderType: "utilityCooldown" },
];
const STRINGS = ["always", "inCombat", "icons", "bars", "both", "none", "x", ""];
const SPACES = [" ", "\n", "\r\n", "\t", "  "];

/** Are two values the same, tables by what they hold? */
function isSame(a: unknown, b: unknown): boolean {
    if (type(a) !== "table" || type(b) !== "table") return a === b;
    const left = a as Record<string, unknown>;
    const right = b as Record<string, unknown>;
    for (const [key, value] of pairs(left)) if (!isSame(value, right[key as string])) return false;
    for (const [key] of pairs(right)) if (left[key as string] === undefined) return false;
    return true;
}

/** The keys whose values differ. */
function listDifferent(got: Record<string, unknown>, wanted: Record<string, unknown>): string {
    const keys: string[] = [];
    for (const [key, value] of pairs(got)) if (!isSame(value, wanted[key as string])) keys.push(key as string);
    for (const [key] of pairs(wanted)) if (got[key as string] === undefined) keys.push(key as string);
    return keys.join(", ");
}

/** The settings of the profile, as an export carries them. */
const readSettings = (world: World) => readData(exportString(world))!.settings as Record<string, unknown>;

/** Some of the profile's settings changed at random, each to a value of its default's type (the addon puts wrong ones right). */
function createSettings(random: Random, defaults: Record<string, unknown>): Record<string, unknown> {
    const settings: Record<string, unknown> = {};
    for (const [key, value] of pairs(defaults)) {
        if (!random.isChance(0.4)) continue;
        if (type(value) === "number") settings[key as string] = random.isChance(0.7) ? random.pickIndex(300) : random.pickIndex(10) / 4;
        else if (type(value) === "boolean") settings[key as string] = random.isChance(0.5);
        else if (type(value) === "string") settings[key as string] = random.pickOne(STRINGS);
    }
    return settings;
}

function pickSpells(random: Random): { id: number; reminderType: string }[] {
    return SPELL_POOL.filter(() => random.isChance(0.4));
}

/** The string with spaces and line breaks put in at random. */
function spread(text: string, random: Random): string {
    let spread = text;
    for (let count = random.pickIndex(6); count > 0; count--) {
        const at = random.pickIndex(spread.length + 1);
        spread = spread.substring(0, at) + random.pickOne(SPACES) + spread.substring(at);
    }
    return spread;
}

/** The added spells a character must have after the import: its own, then the string's it lacked, each once. */
function joinSpells(mine: { id: number; reminderType: string }[], theirs: { id: number; reminderType: string }[]): unknown[] {
    const joined = [...mine];
    for (const spell of theirs) {
        if (!joined.some((each) => each.id === spell.id && each.reminderType === spell.reminderType)) joined.push(spell);
    }
    return joined;
}

/** One case: what went wrong, if anything. */
function playCase(seed: number, defaults: Record<string, unknown>): string | undefined {
    const random = createRandom(seed * 15485863);
    const theirSpells = pickSpells(random);
    const source = openShare({ ...createSettings(random, defaults), addedSpells: theirSpells });
    const text = exportString(source);
    const wanted = readSettings(source);
    const mySpells = pickSpells(random);
    const world = openShare({ ...createSettings(random, defaults), addedSpells: mySpells });
    const isAsNew = random.isChance(0.5);
    const pasted = spread(text, random);
    if (isAsNew) {
        importAsNew(world, pasted);
        answer(world, "Use");
    } else importIntoMine(world, pasted);
    const reloaded = reloadWorld(world);
    reloaded.advance(1);
    openProfilesWindow(reloaded);
    const how = isAsNew ? "as new" : "into mine";
    const got = readSettings(reloaded);
    if (!isSame(got, wanted)) return `${how}: the settings differ from the export's: ${listDifferent(got, wanted)}`;
    if (!isSame(reloaded.getSavedSettings()?.addedSpells, joinSpells(mySpells, theirSpells))) return `${how}: the added spells`;
    reloaded.setOption("importString", text);
    reloaded.setOption("importInto", undefined);
    const question = readQuestion(reloaded);
    if (!question.includes("0 of its settings differ from yours; it adds 0 spells.")) return `${how}: again, it asks "${question}"`;
    return undefined;
}

describe("shared profile strings, round trip by fuzzing", () => {
    it("give the other character the same settings and the spells once each, and then have nothing more to change", () => {
        const defaults = readSettings(openShare({}));
        const wrong: string[] = [];
        for (let seed = 1; seed <= CASES && wrong.length < 5; seed++) {
            const [didSucceed, problem] = pcall(() => playCase(seed, defaults));
            if (!didSucceed) wrong.push(`#${seed}: broke: ${tostring(problem)}`);
            else if (problem !== undefined) wrong.push(`#${seed}: ${problem}`);
        }
        expect(`${wrong.length} wrong: ${wrong.join(" | ")}`).toBe("0 wrong: ");
    });
});

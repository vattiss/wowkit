// Shared profile strings, by fuzzing (issue #93): random data under a profile's real keys and made-up ones, values of every
// type nested at random, and real exports cut, padded and changed letter by letter. Each is taken in both ways. Nothing
// may break: a profile made of it holds only a profile's keys, each of its default's type, and the addon goes on after
// the reload. Each case is played from its seed: a failure names it, to be played again.
import { createRandom, describe, expect, it, type Random, reloadWorld, type World } from "@wowkit/test-kit";
import { exportString, importAsNew, importIntoMine, makeString, openShare, readData, readProfiles } from "./profile-share.helpers";

const DATA_CASES = 40;
const MUTATION_CASES = 40;
/** What an import may leave in a profile beside its settings. */
const EXTRAS = ["importedAddedSpells"];

/** A value of any kind, tables nested a few deep, keys real or made up. */
function createValue(random: Random, keys: string[], depth: number): unknown {
    const kind = random.pickIndex(depth > 2 ? 4 : 6);
    if (kind === 0) return random.pickIndex(3000) - 1000;
    if (kind === 1) return random.pickOne(["", "x", "always", "icons", "|cffff0000", "missingBuff"]);
    if (kind === 2) return random.isChance(0.5);
    if (kind === 3) return random.pickIndex(10) / 3;
    const table: Record<string, unknown> = {};
    for (let count = random.pickIndex(5); count > 0; count--) {
        const key = random.isChance(0.5)
            ? random.pickOne(keys)
            : random.isChance(0.5)
              ? `k${random.pickIndex(9)}`
              : random.pickIndex(4) + 1;
        table[key as string] = createValue(random, keys, depth + 1);
    }
    return table;
}

/** The profile's keys and each default's type, from an export of the defaults. */
function readDefaultTypes(): Record<string, string> {
    const settings = readData(exportString(openShare({})))!.settings as Record<string, unknown>;
    const types: Record<string, string> = {};
    for (const [key, value] of pairs(settings)) types[key as string] = type(value);
    return types;
}

/** What is wrong with the profiles the account keeps: a key no profile has, or a value not of its default's type. */
function findWrongKeys(world: World, types: Record<string, string>): string[] {
    const wrong: string[] = [];
    for (const [name, profile] of pairs(readProfiles(world))) {
        for (const [key, value] of pairs(profile ?? {})) {
            if (EXTRAS.includes(key as string)) continue;
            if (types[key as string] !== type(value)) wrong.push(`${name as string}.${key as string}=${type(value)}`);
        }
    }
    return wrong;
}

/** Takes the string in both ways, then reloads and plays on; what went wrong, if anything. */
function tryImport(text: string, types: Record<string, string>): string | undefined {
    const world = openShare({});
    const [didSucceed, problem] = pcall(() => {
        importAsNew(world, text);
        importIntoMine(world, text);
        const reloaded = reloadWorld(world);
        reloaded.advance(3);
        return findWrongKeys(reloaded, types).join(" ");
    });
    if (!didSucceed) return `broke: ${tostring(problem)}`;
    return problem !== "" ? `kept ${problem}` : undefined;
}

/** A real export changed at random: letters cut, added or swapped, or the string cut short. */
function mutate(text: string, random: Random): string {
    let mutated = text;
    for (let count = 1 + random.pickIndex(3); count > 0; count--) {
        const at = 1 + random.pickIndex(math.max(mutated.length, 1));
        const kind = random.pickIndex(4);
        if (kind === 0) mutated = mutated.substring(0, at - 1) + mutated.substring(at);
        else if (kind === 1) mutated = mutated.substring(0, at) + random.pickOne(["1", "9", ":", "A", " ", "|"]) + mutated.substring(at);
        else if (kind === 2) mutated = mutated.substring(0, at - 1) + random.pickOne(["0", "7", "x"]) + mutated.substring(at);
        else mutated = mutated.substring(0, at);
    }
    return mutated;
}

describe("shared profile strings, by fuzzing", () => {
    it("never break the addon, nor leave a key or a type no profile has, whatever data they hold", () => {
        const types = readDefaultTypes();
        const keys = Object.keys(types);
        const wrong: string[] = [];
        for (let seed = 1; seed <= DATA_CASES && wrong.length < 5; seed++) {
            const random = createRandom(seed * 86028121);
            const settings = createValue(random, keys, 0);
            const data = {
                kind: "GlowingBarsProfile",
                format: random.pickOne([1, 1, 0, -3]),
                name: createValue(random, keys, 2),
                settings,
            };
            const problem = tryImport(makeString({ ...data, addedSpells: createValue(random, keys, 1) }), types);
            if (problem !== undefined) wrong.push(`#${seed}: ${problem}`);
        }
        expect(`${wrong.length} wrong: ${wrong.join(" | ")}`).toBe("0 wrong: ");
    });

    it("never break the addon when a real export is damaged", () => {
        const types = readDefaultTypes();
        const text = exportString(
            openShare({ messageSize: 150, shouldUseDebuffs: true, addedSpells: [{ id: 2512, reminderType: "lowStock" }] }),
        );
        const wrong: string[] = [];
        for (let seed = 1; seed <= MUTATION_CASES && wrong.length < 5; seed++) {
            const mutated = mutate(text, createRandom(seed * 179424673));
            const problem = tryImport(mutated, types);
            if (problem !== undefined) wrong.push(`#${seed} "${mutated}": ${problem}`);
        }
        expect(`${wrong.length} wrong: ${wrong.join(" | ")}`).toBe("0 wrong: ");
    });
});

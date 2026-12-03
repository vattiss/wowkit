// A profile's name, by brute force: names of letters one to four bytes long (UTF-8), of every length around the 48 bytes a
// name may have, after the game's escape codes, line breaks or spaces, and names of letters mixed at random. Each comes in
// by an imported string, and some by the New profile box. The name the profile gets is whole letters only, at most 48
// bytes, with no escape code or control byte, and as much of the name typed as fits.
import { createRandom, describe, expect, it, type World } from "@wowkit/test-kit";
import { answer, importAsNew, makeString, openShare, readProfiles } from "./profile-share.helpers";

const MOST_BYTES = 48;
const LETTERS = ["a", "é", "ж", "€", "😀"];
const BEFORE = ["", "  ", "|cffff0000", "\n\t", "|"];

/** Is the text whole letters (UTF-8): each first byte followed by as many continuing ones as it says? */
function isWholeLetters(text: string): boolean {
    let index = 1;
    while (index <= text.length) {
        const first = string.byte(text, index);
        const extra = first < 0x80 ? 0 : first >= 0xf0 ? 3 : first >= 0xe0 ? 2 : first >= 0xc0 ? 1 : -1;
        if (extra < 0) return false;
        for (let next = index + 1; next <= index + extra; next++) {
            const byte = next <= text.length ? string.byte(text, next) : 0;
            if (byte < 0x80 || byte >= 0xc0) return false;
        }
        index += extra + 1;
    }
    return true;
}

/** The name as it must be kept, before the cut: no escape codes nor control bytes, no spaces around it. */
function stripName(text: string): string {
    const [plain] = string.gsub(text, "[|%c]", "");
    const [trimmed] = string.gsub(plain, "^%s*(.-)%s*$", "%1");
    return trimmed;
}

/** What is wrong with the name a profile got from the name typed, if anything. */
function checkName(typed: string, got: string): string | undefined {
    const stripped = stripName(typed);
    if (!isWholeLetters(got)) return "a letter cut";
    if (got.length > MOST_BYTES) return `${got.length} bytes`;
    if (string.find(got, "[|%c]")[0] !== undefined) return "an escape code or a control byte";
    if (stripped.substring(0, got.length) !== got) return "not the start of the name typed";
    // As much as fits: the whole name, or within a letter (at most 4 bytes) of the limit
    if (got.length < stripped.length && got.length <= MOST_BYTES - 4) return `cut at ${got.length} of ${stripped.length} bytes`;
    return undefined;
}

/** Imports a string of this name as a new profile; the name it got before " (imported)", or why there is none. */
function importName(world: World, name: string): string | undefined {
    const before = new Set(Object.keys(readProfiles(world)));
    importAsNew(world, makeString({ kind: "GlowingBarsProfile", format: 1, name, settings: {} }));
    for (const [key] of pairs(readProfiles(world))) {
        if (before.has(key as string)) continue;
        const [base] = string.match(key as string, "^(.*) %(imported%)");
        return base;
    }
    return undefined;
}

/** Every letter, every junk before it, every length around the limit. */
function listNames(letter: string): string[] {
    const names: string[] = [];
    const lowest = math.floor((MOST_BYTES - 8) / letter.length);
    const highest = math.ceil((MOST_BYTES + 8) / letter.length);
    for (const junk of BEFORE) {
        for (const count of [0, 1, ...Array.from({ length: highest - lowest + 1 }, (_, step) => lowest + step)]) {
            names.push(junk + string.rep(letter, count));
        }
    }
    return names;
}

describe("a profile's name, by brute force", () => {
    it("is whole letters, at most 48 bytes, clean, and as much as fits, from an imported string", () => {
        const wrong: string[] = [];
        for (const letter of LETTERS) {
            const world = openShare({});
            for (const typed of listNames(letter)) {
                const got = importName(world, typed);
                const expected = stripName(typed) === "" ? "Profile" : undefined;
                const problem =
                    got === undefined
                        ? "no profile"
                        : expected !== undefined
                          ? got === expected
                              ? undefined
                              : got
                          : checkName(typed, got);
                if (problem !== undefined && wrong.length < 5) wrong.push(`"${typed}": ${problem}`);
            }
        }
        expect(`${wrong.length} wrong: ${wrong.join(" | ")}`).toBe("0 wrong: ");
    });

    it("is so for letters mixed at random too, also from the New profile box", () => {
        const random = createRandom(32452843);
        const names: string[] = [];
        for (let step = 1; step <= 120; step++) {
            let typed = random.isChance(0.3) ? random.pickOne(BEFORE) : "";
            for (let count = 10 + random.pickIndex(30); count > 0; count--) typed += random.pickOne(LETTERS);
            names.push(typed);
        }
        const wrong: string[] = [];
        const world = openShare({});
        for (const typed of names) {
            const got = importName(world, typed);
            const problem = got === undefined ? "no profile" : checkName(typed, got);
            if (problem !== undefined && wrong.length < 5) wrong.push(`"${typed}": ${problem}`);
        }
        // A world of its own for each: a new profile is asked for, then made
        for (const typed of names.filter((_, index) => index % 10 === 0)) {
            const fresh = openShare({});
            fresh.setOption("newProfile", typed);
            answer(fresh, "Start");
            const made = Object.keys(readProfiles(fresh)).find((name) => name !== "Me - Forever (Human Priest)");
            const problem = made === undefined ? "no profile" : checkName(typed, made);
            if (problem !== undefined && wrong.length < 5) wrong.push(`box "${typed}": ${problem}`);
        }
        expect(`${wrong.length} wrong: ${wrong.join(" | ")}`).toBe("0 wrong: ");
    });
});

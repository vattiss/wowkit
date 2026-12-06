// Sharing a profile as a string (issue #93), in the Profiles window: Export shows this profile's settings and added spells
// as a string; a pasted one is taken in, into this profile (asked first, then reloaded) or as a profile of its own that
// Copy from takes into a character, its added spells with it. A character's own settings never travel. Whatever is
// wrong in a string falls back to the default, and one that is not ours changes nothing.
import { describe, expect, it, reloadWorld } from "@wowkit/test-kit";
import {
    answer,
    exportString,
    importAsNew,
    importIntoMine,
    makeString,
    openShare,
    OWN_PROFILE,
    readData,
    readProfiles,
    readQuestion,
    saysDamaged,
} from "./profile-share.helpers";
import { isOfferingReload, isTelling } from "./profiles.helpers";

const ADDED = [{ id: 1297774, reminderType: "missingBuff" }];
/** A profile someone set up: some looks, switches and sliders, a spell added, and a few settings of the character's own. */
const SET_UP = {
    messageSize: 150,
    shouldUseDebuffs: true,
    outOfCombatUpdateMs: 300,
    styles: { missingBuff: { color: [1, 0, 0], glowOn: "bars" } },
    procRules: [{ spellId: 407676, kind: "myRole", value: 1, result: "glow", priority: 1 }],
    addedSpells: ADDED,
    isDisabled: true,
    tableTab: "procs",
};

describe("exporting a profile", () => {
    it("shows its settings and added spells as a string, without the character's own", () => {
        const data = readData(exportString(openShare(SET_UP)))!;
        const settings = data.settings as Record<string, unknown>;
        expect(data.kind).toBe("GlowingBarsProfile");
        expect(settings.messageSize).toBe(150);
        // The Debuffs tab's old beta switch goes too, for an older build
        expect([settings.isMissingDebuffEnabled, settings.shouldUseDebuffs]).toEqual([true, true]);
        expect(data.addedSpells).toEqual(ADDED);
        expect(settings.isDisabled).toBe(undefined);
        expect(settings.tableTab).toBe(undefined);
        expect(settings.addedSpells).toBe(undefined);
    });
});

describe("importing a profile into this one", () => {
    it("takes its settings once the interface reloads, after asking, and adds its spells to this character's", () => {
        const text = exportString(openShare(SET_UP));
        const world = openShare({ addedSpells: [{ id: 2512, reminderType: "lowStock" }] });
        importIntoMine(world, text);
        expect(isOfferingReload(world)).toBe(true);
        expect(world.getSavedSettings()?.addedSpells).toEqual([{ id: 2512, reminderType: "lowStock" }, ...ADDED]);
        const reloaded = reloadWorld(world);
        reloaded.advance(1);
        const saved = reloaded.getSavedSettings()!;
        expect(saved.messageSize).toBe(150);
        expect(saved.outOfCombatUpdateMs).toBe(300);
        expect((saved.procRules as unknown[]).length).toBe(1);
        // The character's own settings stay its own
        expect(saved.isDisabled).toBe(false);
    });

    it("adds no spell twice", () => {
        const text = exportString(openShare(SET_UP));
        const world = openShare({ addedSpells: ADDED });
        importIntoMine(world, text);
        expect(world.getSavedSettings()?.addedSpells).toEqual(ADDED);
    });

    it("changes nothing until asked: Cancel leaves the profile as it is", () => {
        const text = exportString(openShare(SET_UP));
        const world = openShare({ messageSize: 90 });
        world.setOption("importString", text);
        world.setOption("importInto", undefined);
        const box = world.frames.find((frame) => frame.name === "GlowingBarsProfilesQuestion");
        const cancel = world.frames.find((frame) => frame.parent === box && frame.text === "Cancel")!;
        cancel.scripts.OnClick!(cancel);
        expect(readProfiles(world)[OWN_PROFILE]?.messageSize).toBe(90);
    });
});

describe("importing a profile as a new one", () => {
    it("keeps it apart, named after the one it was made of, and leaves this profile alone", () => {
        const text = exportString(openShare(SET_UP));
        const world = openShare({ messageSize: 90 });
        importAsNew(world, text);
        const name = `${OWN_PROFILE} (imported)`;
        expect(readProfiles(world)[name]?.messageSize).toBe(150);
        expect(readProfiles(world)[OWN_PROFILE]?.messageSize).toBe(90);
        expect(world.chat.some((line) => line.includes(`Imported as the profile ${name}`))).toBe(true);
        // A second import takes a number
        importAsNew(world, text);
        expect(readProfiles(world)[`${name} 2`] !== undefined).toBe(true);
    });

    it("hands its added spells to the character that copies it", () => {
        const text = exportString(openShare(SET_UP));
        const world = openShare({});
        importAsNew(world, text);
        expect(world.getSavedSettings()?.addedSpells).toEqual([]);
        world.setOption("copyProfile", `${OWN_PROFILE} (imported)`);
        const box = world.frames.find((frame) => frame.name === "GlowingBarsProfilesQuestion");
        const copy = world.frames.find((frame) => frame.parent === box && frame.text === "Copy")!;
        copy.scripts.OnClick!(copy);
        expect(world.getSavedSettings()?.addedSpells).toEqual(ADDED);
    });

    it("hands its added spells to the character that switches to it later, as Active profile", () => {
        const text = exportString(openShare(SET_UP));
        const world = openShare({});
        importAsNew(world, text);
        answer(world, "Cancel");
        world.setOption("activeProfile", `${OWN_PROFILE} (imported)`);
        answer(world, "Use");
        expect(world.getSavedSettings()?.profileName).toBe(`${OWN_PROFILE} (imported)`);
        expect(world.getSavedSettings()?.addedSpells).toEqual(ADDED);
    });
});

/** A real profile's data behind another prefix than ours. */
function foreignPrefix(): string {
    const [, rest] = string.match(makeString({ kind: "GlowingBarsProfile", format: 1, settings: { messageSize: 150 } }), "^(GB1:)(.*)$");
    return `XX1:${rest}`;
}

describe("a string that cannot be taken in", () => {
    it("changes nothing, and the chat says why: not ours, cut short, or empty", () => {
        for (const text of [
            "",
            "hello",
            "GB1:",
            "GB1:cbor:999999",
            "XX1:cbor:1",
            makeString({ kind: "Other", format: 1, settings: {} }),
            foreignPrefix(),
        ]) {
            const world = openShare({ messageSize: 90 });
            importIntoMine(world, text);
            importAsNew(world, text);
            expect(saysDamaged(world)).toBe(true);
            expect(readProfiles(world)[OWN_PROFILE]?.messageSize).toBe(90);
            expect(Object.keys(readProfiles(world)).length).toBe(1);
        }
    });

    it("from a newer build asks for an update", () => {
        const world = openShare({});
        importAsNew(world, makeString({ kind: "GlowingBarsProfile", format: 2, settings: {} }));
        expect(isTelling(world, "newer Glowing Bars")).toBe(true);
        expect(Object.keys(readProfiles(world)).length).toBe(1);
    });
});

describe("what is wrong in a string", () => {
    it("falls back to the default, and what is not a profile's setting is left out", () => {
        const settings = { messageSize: "big", styles: "red", procRules: 5, shouldUseDebuffs: true, isDisabled: true, madeUp: 1 };
        const addedSpells = [{ id: "abc", reminderType: "missingBuff" }, { id: 12, reminderType: "evil" }, ...ADDED];
        const world = openShare({});
        importAsNew(world, makeString({ kind: "GlowingBarsProfile", format: 1, name: "|cffff0000Red|r\n", settings, addedSpells }));
        const profile = readProfiles(world)["cffff0000Redr (imported)"]!;
        expect(profile.messageSize).toBe(100);
        expect(profile.procRules).toEqual([]);
        // An older build's debuff switch, on: the debuffs stay on, the switch kept for an older build
        expect([profile.isMissingDebuffEnabled, profile.shouldUseDebuffs]).toEqual([true, true]);
        expect(profile.madeUp).toBe(undefined);
        expect(profile.isDisabled).toBe(undefined);
        expect(profile.importedAddedSpells).toEqual(ADDED);
    });
});

describe("the summary before an import", () => {
    it("says how many settings differ from this profile's and how many spells it brings, before anything changes", () => {
        const text = exportString(openShare(SET_UP));
        const world = openShare({ messageSize: 150, shouldUseDebuffs: true, addedSpells: ADDED });
        world.setOption("importString", text);
        world.setOption("importInto", undefined);
        // The same message size and debuffs, the same spell: the slider, the looks, the proc rules and their rows differ
        const question = readQuestion(world);
        expect(question).toContain(`${OWN_PROFILE} profile?`);
        expect(question).toContain("4 of its settings differ from yours; it adds 0 spells.");
        expect(readProfiles(world)[OWN_PROFILE]?.messageSize).toBe(150);
    });

    it("offers to use a profile imported as a new one at once, its spells with it", () => {
        const text = exportString(openShare(SET_UP));
        const world = openShare({ messageSize: 90 });
        importAsNew(world, text);
        expect(readQuestion(world)).toBe(`Use the ${OWN_PROFILE} (imported) profile on this character now?`);
        answer(world, "Use");
        expect(world.getSavedSettings()?.profileName).toBe(`${OWN_PROFILE} (imported)`);
        expect(world.getSavedSettings()?.addedSpells).toEqual(ADDED);
        expect(isOfferingReload(world)).toBe(true);
    });
});

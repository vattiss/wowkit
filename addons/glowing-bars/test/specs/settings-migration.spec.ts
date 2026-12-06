import { beforeEach, createWorld, describe, expect, it, playAs, PRIEST, type World } from "@wowkit/test-kit";

type Saved = Record<string, unknown>;

/** What 1.9.1 saved for a character who changed its settings. Every value is saved, the unchanged ones too. */
const SAVED_BY_1_9_1: Saved = {
    isMuted: false,
    hideResting: false,
    glowStyle: "still",
    roundGlowStyle: "still",
    showBuff: false,
    showWeapon: true,
    partyGroupMin: 3,
    raidGroupMin: 1,
    showRanks: false,
    showReagents: true,
    showCooldownsOutOfCombat: true,
    cooldownGlowSeconds: 5,
    reagentLow: 9,
    stockLow: 50,
    showStock: true,
    lowAt: { "stock:2512": 100, "reagent:17028": 7, "reagent:spell21562": 3 },
    styles: { buff: { isTextOn: true, opacity: 40, sound: "raidwarning" }, proc: { opacity: 60 } },
    spellStyles: { "cooldown:Recklessness": { isTextOn: true }, "buff:1248401": { opacity: 30 } },
    buffOn: { Fortitude: false },
    barOff: { "2": true },
    barFaded: { "3": true },
    customCues: [
        { id: 2512, kind: "stock" },
        { id: 1248401, kind: "buff" },
    ],
    reagentOn: { "17028": false },
    rankOff: { Smite: true },
    glowOn: { "1719": false },
};

/** The spells' switches but those of the built-in item rows offered on the Procs tab (see proc-rows-built-in-items.spec.ts). */
function readSwitches(settings: Saved): Record<string, unknown> {
    const switches: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(settings.enabledSpells as Record<string, unknown>)) {
        if (!key.startsWith("group:item:")) switches[key] = value;
    }
    return switches;
}

function load(saved: Saved): { world: World; settings: Saved } {
    const world = createWorld((state) => playAs(state, PRIEST), saved);
    world.advance(1);
    return { world, settings: world.getSavedSettings() as Saved };
}

describe("the settings saved by 1.9.1", () => {
    let settings!: Saved;
    let styles!: Record<string, Saved>;
    let spellStyles!: Record<string, Saved>;

    beforeEach(() => {
        settings = load(SAVED_BY_1_9_1).settings;
        styles = settings.styles as Record<string, Saved>;
        spellStyles = settings.spellStyles as Record<string, Saved>;
    });

    it("keep the switches under their new names", () => {
        expect(settings.shouldStayQuietInTowns).toBe(false);
        expect(settings.isMissingBuffEnabled).toBe(false);
        expect(settings.isOldRankEnabled).toBe(false);
        expect(settings.partyGroupFrom).toBe(3);
        expect(settings.enabledBuffs).toEqual({ Fortitude: false });
        // The Holy Candle switched off, then split to the row of its spell (Prayer of Fortitude 1) at the login
        expect(settings.enabledReagents).toEqual({});
        expect(readSwitches(settings)).toEqual({ "1719": false, "21562": false });
        expect(settings.fadedBars).toEqual({ "3": true });
    });

    it("keep what is off, which is false now", () => {
        expect(settings.enabledRanks).toEqual({ Smite: false });
        expect(settings.barsThatGlow).toEqual({ "2": false, trackedBars: false });
    });

    it("keep the look of a type", () => {
        expect(styles.missingBuff?.isMessageOn).toBe(true);
        expect(styles.missingBuff?.glowPercent).toBe(40);
        expect(styles.missingBuff?.sound).toBe("raidwarning");
        expect(styles.proc?.glowPercent).toBe(60);
    });

    it("keep the look of a spell, and of a food by its ID", () => {
        expect(spellStyles["readyCooldown:Recklessness"]?.isMessageOn).toBe(true);
        expect(spellStyles["missingBuff:1248401"]?.glowPercent).toBe(30);
    });

    it("keep the spells and items that were added", () => {
        expect(settings.addedSpells).toEqual([
            { id: 2512, reminderType: "lowStock" },
            { id: 1248401, reminderType: "missingBuff" },
        ]);
    });

    it("warn at the same count: or fewer is one more below", () => {
        expect(settings.reagentBelow).toBe(10);
        expect(settings.stockBelow).toBe(51);
        // The Holy Candle's limit goes to the row of its spell at the login, which keeps the one it had
        expect(settings.belowLimits).toEqual({ "lowStock:2512": 101, "lowReagent:spell21562": 4 });
    });

    it("turn the settings of all glows and cooldowns into looks", () => {
        for (const reminderType of ["missingBuff", "proc", "lowStock"]) expect(styles[reminderType]?.animation).toBe("none");
        expect(settings.roundAnimation).toBe("none");
        expect(styles.readyCooldown?.when).toBe("always");
        expect(styles.readyCooldown?.glowTime).toBe(5);
    });

    it("leave no old name behind", () => {
        for (const name of [
            "isMuted",
            "hideResting",
            "glowStyle",
            "roundGlowStyle",
            "showBuff",
            "reagentLow",
            "lowAt",
            "customCues",
            "glowOn",
            "barOff",
        ]) {
            expect(settings[name]).toBeUndefined();
        }
        expect(styles.buff).toBeUndefined();
        expect(spellStyles["cooldown:Recklessness"]).toBeUndefined();
    });
});

describe("the settings of 1.9.1 left at their defaults", () => {
    it("take the new defaults", () => {
        const { settings } = load({
            reagentLow: 5,
            stockLow: 20,
            cooldownGlowSeconds: 3,
            glowStyle: "circling",
            showCooldownsOutOfCombat: false,
            lowAt: {},
        });
        expect(settings.reagentBelow).toBe(10);
        expect(settings.stockBelow).toBe(20);
        const styles = settings.styles as Record<string, Saved | undefined>;
        expect(styles.readyCooldown).toBeUndefined();
        expect(styles.missingBuff).toBeUndefined();
    });
});

describe("settings already under the new names", () => {
    it("stay as they are, loaded again and again", () => {
        const first = load(SAVED_BY_1_9_1).settings;
        const second = load(first).settings;
        expect(second.reagentBelow).toBe(10);
        expect(second.belowLimits).toEqual(first.belowLimits);
        expect(second.addedSpells).toEqual(first.addedSpells);
        expect(second.enabledRanks).toEqual({ Smite: false });
        expect((second.styles as Record<string, Saved>).missingBuff?.glowPercent).toBe(40);
    });
});

describe("old settings that make no sense", () => {
    const BROKEN: Saved = {
        styles: { buff: "oops", proc: { opacity: 60 } },
        spellStyles: { "cooldown:Recklessness": 5, "buff:Inner Fire": { opacity: 30 }, nameless: { opacity: 20 } },
        reagentLow: "many",
        stockLow: 50,
        lowAt: { "stock:2512": "lots", "stock:2516": 9, nameless: 3 },
        customCues: ["oops", { id: 2512, kind: "stock" }],
        rankOff: "oops",
        barOff: 5,
        glowOn: "oops",
    };

    it("are left out, and the good ones next to them are kept", () => {
        const { settings } = load(BROKEN);
        const styles = settings.styles as Record<string, Saved | undefined>;
        const spellStyles = settings.spellStyles as Record<string, Saved | undefined>;
        expect(styles.proc?.glowPercent).toBe(60);
        expect(styles.missingBuff).toBeUndefined();
        expect(spellStyles["missingBuff:Inner Fire"]?.glowPercent).toBe(30);
        expect(spellStyles["readyCooldown:Recklessness"]).toBeUndefined();
        expect(settings.reagentBelow).toBe(10);
        expect(settings.stockBelow).toBe(51);
        expect((settings.belowLimits as Record<string, number>)["lowStock:2516"]).toBe(10);
        expect((settings.belowLimits as Record<string, number | undefined>)["lowStock:2512"]).toBeUndefined();
        expect(settings.addedSpells).toEqual([{ id: 2512, reminderType: "lowStock" }]);
        expect(settings.enabledRanks).toEqual({});
        expect(settings.barsThatGlow).toEqual({ trackedBars: false });
        expect(readSwitches(settings)).toEqual({});
    });

    it("leave a working addon, even with whole tables that are no tables", () => {
        const { world, settings } = load({ styles: "oops", spellStyles: 5, lowAt: "oops", customCues: 7 });
        expect(settings.styles).toEqual({});
        expect(settings.spellStyles).toEqual({});
        expect(settings.addedSpells).toEqual([]);
        SlashCmdList["GLOWINGBARS"]!("", undefined as never);
        expect(world.findFrame((frame) => frame.name === "GlowingBarsLooks")?.isShown).toBe(true);
    });
});

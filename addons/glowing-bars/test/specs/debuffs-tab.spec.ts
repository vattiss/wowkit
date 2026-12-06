// The Debuffs tab: off by default (its type, switched on in its Defaults row; on where the old beta switch was), the class's own
// debuffs listed without adding them (a hunter's stings and mark, a priest's Shadow Word: Pain, a warrior's Sunder Armor and
// Demoralizing Shout), and its purple look.
import {
    createWorld,
    describe,
    expect,
    it,
    learnSpell,
    playAs,
    PRIEST,
    targetEnemy,
    WARRIOR,
    type FakeFrame,
    type SpellDefinition,
    type World,
} from "@wowkit/test-kit";
import { showTab, switchInTable, toggleTable } from "./table.helpers";
import { cast, createHunter, hideDebuffs, HUNTERS_MARK, SERPENT_STING } from "./missing-debuff.helpers";

const OLD_SWITCH = "Use debuff reminders (beta)";
const MISSING_DEBUFF = "Missing debuff";
/** Saved by a build before the Debuffs tab lost its beta switch, or nothing saved yet (a new player). */
const NOT_CONVERTED = { isDebuffBetaOver: false };

describe("the Debuffs tab", () => {
    /** The rows of the tab shown that name this spell. */
    const countRows = (world: World, label: string) =>
        world.frames.filter(
            (frame) =>
                frame.isShown &&
                frame.fontStrings.some((text) => text.text === label) &&
                world.frames.some((other) => other.parent === frame && other.frameType === "CheckButton"),
        ).length;

    it("is off for a new player: no switch over the tab, its type switched on in its Defaults row", () => {
        const world = createHunter(NOT_CONVERTED);
        expect(world.glowsOn(1)).toBe(0);
        expect(world.getSavedSettings()?.isMissingDebuffEnabled).toBe(false);
        toggleTable();
        showTab(world, "Debuffs");
        expect(world.frames.some((frame) => frame.isShown && frame.fontStrings.some((text) => text.text === OLD_SWITCH))).toBe(false);
        switchInTable(world, MISSING_DEBUFF, true);
        world.advance(1);
        expect(world.glowsOn(1)).toBe(1);
    });

    it("stays on where its old beta switch was on, the switch kept for an older build", () => {
        const world = createHunter({ ...NOT_CONVERTED, shouldUseDebuffs: true });
        expect(world.glowsOn(1)).toBe(1);
        const saved = world.getSavedSettings()!;
        expect([saved.isMissingDebuffEnabled, saved.shouldUseDebuffs]).toEqual([true, true]);
    });

    it("is off where the old switch was off, or the type was switched off under it", () => {
        expect(createHunter({ ...NOT_CONVERTED, shouldUseDebuffs: false }).glowsOn(1)).toBe(0);
        expect(createHunter({ ...NOT_CONVERTED, shouldUseDebuffs: true, isMissingDebuffEnabled: false }).glowsOn(1)).toBe(0);
    });

    it("stays on once switched on, whatever the old switch says", () => {
        const world = createHunter({ ...NOT_CONVERTED, shouldUseDebuffs: false });
        switchInTable(world, MISSING_DEBUFF, true);
        const again = createHunter({ ...NOT_CONVERTED, ...world.getSavedSettings(), shouldUseDebuffs: false });
        expect(again.glowsOn(1)).toBe(1);
    });

    it("is the tab the table opens on after a login, when it was the last one shown", () => {
        const world = createHunter({ tableTab: "debuffs" });
        expect(world.getSavedSettings()?.tableTab).toBe("debuffs");
    });

    it("has a hunter's Serpent Sting and Hunter's Mark without adding them", () => {
        const world = createHunter({ addedSpells: [] });
        expect(world.glowsOn(1)).toBe(1);
        expect(world.glowsOn(2)).toBe(1);
        toggleTable();
        showTab(world, "Debuffs");
        expect(countRows(world, SERPENT_STING.name)).toBe(1);
        expect(countRows(world, HUNTERS_MARK.name)).toBe(1);
    });

    it("has a warrior's Sunder Armor and Demoralizing Shout without adding them, one row each when added by hand too", () => {
        const sunder: SpellDefinition = { id: 7386, name: "Sunder Armor", rank: 1, icon: 132363, isHarmful: true, maxRange: 5 };
        const shout: SpellDefinition = { id: 1160, name: "Demoralizing Shout", rank: 1, icon: 132366, isHarmful: true };
        for (const isAdded of [false, true]) {
            const added = isAdded ? [sunder, shout].map((spell) => ({ id: spell.id, reminderType: "missingDebuff" })) : [];
            const world = createWorld(
                (state) => {
                    playAs(state, WARRIOR);
                    learnSpell(state, sunder);
                    learnSpell(state, shout);
                    state.bars[1] = sunder.id;
                    state.bars[2] = shout.id;
                    targetEnemy(state, { yards: 4 });
                },
                { shouldUseDebuffs: true, addedSpells: added },
            );
            world.advance(1);
            expect([world.glowsOn(1), world.glowsOn(2)]).toEqual([1, 1]);
            toggleTable();
            showTab(world, "Debuffs");
            expect([countRows(world, sunder.name), countRows(world, shout.name)]).toEqual([1, 1]);
            toggleTable();
        }
    });

    it("has one row for a debuff both listed and added", () => {
        const world = createHunter();
        toggleTable();
        showTab(world, "Debuffs");
        expect(countRows(world, SERPENT_STING.name)).toBe(1);
        expect(world.glowsOn(1)).toBe(1);
    });

    it("names a debuff both listed and added once in the message", () => {
        const world = createHunter({ styles: { missingDebuff: { isMessageOn: true, messageTextChoice: "typeAndName" } } });
        world.advance(1);
        const [, count] = string.gsub(world.notice(), SERPENT_STING.name, "");
        expect(count).toBe(1);
    });

    it("lets a listed debuff be switched off in its row", () => {
        const world = createHunter({ addedSpells: [] });
        toggleTable();
        showTab(world, "Debuffs");
        switchInTable(world, SERPENT_STING.name, false);
        world.advance(1);
        expect(world.glowsOn(1)).toBe(0);
        expect(world.glowsOn(2)).toBe(1);
    });

    it("glows purple by default", () => {
        const world = createHunter();
        const button = (_G as unknown as Record<string, FakeFrame>).ActionButton1;
        const glow = world.frames.find(
            (frame) => frame.parent === button && frame.template === "ActionButtonSpellAlertTemplate" && frame.isShown,
        )!;
        expect(glow.ProcLoopFlipbook!.vertexColor!.slice(0, 3)).toEqual([0.65, 0.3, 1]);
    });

    it("has Shadow Word: Pain for a priest, gone at a cast", () => {
        const pain: SpellDefinition = { id: 589, name: "Shadow Word: Pain", rank: 1, icon: 136207, isHarmful: true, maxRange: 30 };
        const world = createWorld(
            (state) => {
                playAs(state, PRIEST);
                learnSpell(state, pain);
                state.bars[1] = pain.id;
                state.isInCombat = true;
                hideDebuffs(state);
                state.auraSecrecy.hiddenSpells[pain.id] = true;
                targetEnemy(state);
            },
            { shouldUseDebuffs: true },
        );
        world.advance(1);
        expect(world.glowsOn(1)).toBe(1);
        cast(world, pain);
        expect(world.glowsOn(1)).toBe(0);
    });

    it("glows only where the spell can be cast: in its range, and usable", () => {
        const world = createHunter({ addedSpells: [] });
        world.state.target!.yards = 60;
        world.advance(2);
        // Serpent Sting (35 yards) is out of range, Hunter's Mark (100) is not
        expect(world.glowsOn(1)).toBe(0);
        expect(world.glowsOn(2)).toBe(1);
        world.state.target!.yards = 10;
        world.state.unusableSpells[HUNTERS_MARK.id] = true;
        world.advance(1);
        expect(world.glowsOn(1)).toBe(1);
        expect(world.glowsOn(2)).toBe(0);
    });

    it("shows with an enemy targeted by default, in a fight or not", () => {
        const world = createHunter({ addedSpells: [] }, false);
        world.state.isInCombat = false;
        world.fire("PLAYER_REGEN_ENABLED");
        world.advance(6);
        expect(world.glowsOn(1)).toBe(1);
    });

    it("has Corruption and Curse of Agony for a warlock", () => {
        const corruption: SpellDefinition = { id: 172, name: "Corruption", rank: 1, icon: 136118, isHarmful: true, maxRange: 30 };
        const agony: SpellDefinition = { id: 980, name: "Curse of Agony", rank: 1, icon: 136139, isHarmful: true, maxRange: 30 };
        const world = createWorld(
            (state) => {
                playAs(state, { name: "Warlock", token: "WARLOCK", id: 9 });
                learnSpell(state, corruption);
                learnSpell(state, agony);
                state.bars[1] = corruption.id;
                state.bars[2] = agony.id;
                targetEnemy(state);
            },
            { shouldUseDebuffs: true },
        );
        world.advance(6);
        expect(world.glowsOn(1)).toBe(1);
        expect(world.glowsOn(2)).toBe(1);
    });

    it("has the Show unlearned spells switch, though every debuff of the class is learned", () => {
        const world = createHunter();
        toggleTable();
        showTab(world, "Debuffs");
        const isShown = (frame: FakeFrame | undefined): boolean => frame === undefined || (frame.isShown && isShown(frame.parent));
        expect(
            world.frames.some((frame) => isShown(frame) && frame.fontStrings.some((text) => text.text === "Show unlearned spells")),
        ).toBe(true);
    });

    it("leaves a priest's Shadow Word: Pain its row on the Procs tab with a proc rule, each row with its own switch", () => {
        const pain: SpellDefinition = { id: 589, name: "Shadow Word: Pain", rank: 1, icon: 136207, isHarmful: true, maxRange: 30 };
        const rule = { spellId: pain.id, kind: "inRange", result: "glow", priority: 1 };
        const world = createWorld(
            (state) => {
                playAs(state, PRIEST);
                learnSpell(state, pain);
            },
            { shouldUseDebuffs: true, shouldUseProcRules: true, procRules: [rule] },
        );
        world.advance(1);
        toggleTable();
        showTab(world, "Procs");
        expect(countRows(world, pain.name)).toBe(1);
        showTab(world, "Debuffs");
        expect(countRows(world, pain.name)).toBe(1);
        switchInTable(world, pain.name, false);
        const switches = world.getSavedSettings()!.enabledSpells as Record<string, boolean | undefined>;
        expect([switches["debuff:589"], switches["589"]]).toEqual([false, undefined]);
    });
});

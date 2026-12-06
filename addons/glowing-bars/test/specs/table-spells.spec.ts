import {
    beforeEach,
    createWorld,
    describe,
    expect,
    it,
    learnSpell,
    playAs,
    WARRIOR,
    type ClientState,
    type FakeFrame,
    type SpellDefinition,
    type World,
    PRIEST,
    SMITE_RANK_1,
    SMITE_RANK_2,
} from "@wowkit/test-kit";
import { LOW_REAGENT, MISSING_TRACKING, RECKLESSNESS, findAddRowOf, findLabel, toggleTable, showUnlearned } from "./table.helpers";

const INNER_FIRE_NAME = "Inner Fire";

describe("the spells of the table, fixed and added by the player", () => {
    const RECKLESSNESS_ELSEWHERE: SpellDefinition = { ...RECKLESSNESS, id: 777001, rank: 1 };
    const SHIELD_BASH: SpellDefinition = { id: 72, name: "Shield Bash", rank: 1, icon: 132357, cooldownSeconds: 12, isHarmful: true };
    let world!: World;

    const findAddRow = (tab?: string) => findAddRowOf(world, tab);

    function findIdBox(label: string): FakeFrame {
        const row = findLabel(world, label)!.parent;
        return world.frames.filter((frame) => frame.parent === row && frame.frameType === "EditBox")[1]!;
    }

    function state(): ClientState {
        return world.state;
    }

    function readSettings(): Record<string, unknown> {
        return world.getSavedSettings() as Record<string, unknown>;
    }

    beforeEach(() => {
        world = createWorld(
            (state) => {
                playAs(state, WARRIOR);
                learnSpell(state, RECKLESSNESS);
                learnSpell(state, SHIELD_BASH);
                state.spells[RECKLESSNESS_ELSEWHERE.id] = RECKLESSNESS_ELSEWHERE;
                state.bars[2] = RECKLESSNESS.id;
                state.bars[4] = SHIELD_BASH.id;
                // The add row as it is without the proc rules: with them, a proc is added as a row of the player's (see proc-add-row)
            },
            { shouldUseProcRules: false },
        );
        world.advance(1);
        toggleTable();
    });

    it("shows the ID of a cooldown in its row", () => {
        const box = findIdBox("Recklessness");
        expect(box.text).toBe("1719");
    });

    it("lists the types of its tab, and shows the one picked", () => {
        const listTypes = (tab: string) =>
            world
                .openMenu(findAddRow(tab).reminderType)
                .map((choice) => choice.label)
                .join(", ");
        expect(listTypes("Cooldowns")).toBe("Ready cooldown, Utility cooldown");
        expect(listTypes("Procs")).toBe("Proc");
        expect(listTypes("Buffs")).toBe("Missing buff, Weapon buff, Missing seal, Missing tracking");
        const { reminderType: kind } = findAddRow("Buffs");
        world.pickFromMenu(kind, MISSING_TRACKING);
        expect(kind.text).toBe(MISSING_TRACKING);
        const chosen = world.openMenu(kind).filter((choice) => choice.isChosen());
        expect(chosen.map((choice) => choice.label)).toEqual([MISSING_TRACKING]);
    });

    it("says what to enter under the add row, not on its box: the ID the type picked takes", () => {
        const readTip = (tab: string, type?: string) => {
            const { box, reminderType } = findAddRow(tab);
            if (type !== undefined) world.pickFromMenu(reminderType, type);
            expect(box.scripts.OnEnter).toBeUndefined();
            return box.parent!.fontStrings.map((text) => text.text ?? "").join(" | ");
        };
        expect(readTip("Cooldowns")).toContain("a spell, or a trinket. Enter its Spell ID");
        expect(readTip("Consumables", "Low stock")).toContain("Enter its Item ID");
        expect(readTip("Buffs", "Weapon buff")).toContain("sharpening stone");
        world.pickFromMenu(findAddRow("Consumables").reminderType, "Low stock");
        expect(findLabel(world, "Add Item by ID")).toBeDefined();
        world.pickFromMenu(findAddRow("Consumables").reminderType, LOW_REAGENT);
        expect(findLabel(world, "Add Spell by ID")).toBeDefined();
        expect(findLabel(world, "Add Item by ID")).toBeUndefined();
    });

    it("takes a fixed ID for a cooldown of the list", () => {
        const box = findIdBox("Recklessness");
        box.text = "777001";
        box.scripts.OnEditFocusLost!(box);
        expect((readSettings().idOverrides as Record<string, number>)["1719"]).toBe(777001);
        expect(findIdBox("Recklessness").text).toBe("777001");
    });

    it("keeps the ID and says so when the client knows no spell by the new one", () => {
        const box = findIdBox("Recklessness");
        box.text = "999999";
        box.scripts.OnEditFocusLost!(box);
        expect((readSettings().idOverrides as Record<string, number>)["1719"]).toBeUndefined();
        expect(world.notice()).toContain("No spell found with ID 999999.");
        expect(box.text).toBe("1719");
    });

    it("adds a spell by its ID as a cooldown, which then glows when it is back in a fight", () => {
        const { box, add } = findAddRow();
        box.text = "72";
        add.scripts.OnClick!(add);
        expect(readSettings().addedSpells).toEqual([{ id: 72, reminderType: "readyCooldown" }]);
        expect(findLabel(world, SHIELD_BASH.name)).toBeDefined();
        world.state.isInCombat = true;
        world.state.cooldowns[SHIELD_BASH.id] = { start: 0, duration: 99999 };
        world.advance(0.5);
        world.state.cooldowns[SHIELD_BASH.id] = undefined;
        world.advance(0.5);
        expect(world.glowsOn(4)).toBe(1);
    });

    it("adds a spell as a proc once Proc is picked", () => {
        const { box, reminderType, add } = findAddRow("Procs");
        world.pickFromMenu(reminderType, "Proc");
        box.text = "72";
        add.scripts.OnClick!(add);
        expect(readSettings().addedSpells).toEqual([{ id: 72, reminderType: "proc" }]);
    });

    it("does not add a spell that is in the list already, and says so", () => {
        const { box, add } = findAddRow();
        box.text = "1719";
        add.scripts.OnClick!(add);
        expect(readSettings().addedSpells).toEqual([]);
        expect(world.notice()).toContain("Recklessness is already in the list.");
    });

    it("does not add a spell with no cooldown as a cooldown, and says so", () => {
        const { box, add } = findAddRow();
        state().spells[687] = { id: 687, name: "Demon Skin", rank: 1, icon: 136185, isHelpful: true };
        box.text = "687";
        add.scripts.OnClick!(add);
        expect(readSettings().addedSpells).toEqual([]);
        expect(world.notice()).toContain("Demon Skin has no cooldown, pick another type.");
    });

    it("adds an equipped trinket's use spell as a cooldown: the item has the cooldown", () => {
        const { box, add } = findAddRow();
        state().spells[23271] = { id: 23271, name: "Ephemeral Power", rank: 1, icon: 1, isHelpful: true };
        state().itemUseSpells[18820] = 23271;
        state().equippedItems[13] = 18820;
        box.text = "23271";
        add.scripts.OnClick!(add);
        expect(readSettings().addedSpells).toEqual([{ id: 23271, reminderType: "readyCooldown" }]);
    });

    it("does not add a spell as another type than the one picked, even one with a reagent", () => {
        const { box, reminderType, add } = findAddRow();
        const picked = reminderType.text;
        state().spells[29893] = { id: 29893, name: "Ritual of Souls", rank: 1, icon: 136194, isHelpful: true };
        state().reagentTexts[29893] = "Soul Shard";
        box.text = "29893";
        add.scripts.OnClick!(add);
        expect(readSettings().addedSpells).toEqual([]);
        expect(world.notice()).toContain("Ritual of Souls has no cooldown, pick another type.");
        expect(reminderType.text).toBe(picked);
        expect(box.text).toBe("29893");
    });

    it("does not add a spell with a cooldown and no reagent as a low reagent, and says so", () => {
        const { box, reminderType, add } = findAddRow("Consumables");
        world.pickFromMenu(reminderType, LOW_REAGENT);
        box.text = "72";
        add.scripts.OnClick!(add);
        expect(readSettings().addedSpells).toEqual([]);
        expect(world.notice()).toContain("Shield Bash uses no reagent, pick another type.");
    });

    it("takes out an added spell with its X button", () => {
        const { box, add } = findAddRow();
        box.text = "72";
        add.scripts.OnClick!(add);
        const row = findLabel(world, SHIELD_BASH.name)!.parent;
        const remove = world.frames.filter((frame) => frame.parent === row && frame.template === "UIPanelButtonTemplate")[2]!;
        remove.scripts.OnClick!(remove);
        expect(readSettings().addedSpells).toEqual([]);
    });
});

describe("the spells of other types a player adds", () => {
    const DEMON_SKIN: SpellDefinition = { id: 687, name: "Demon Skin", rank: 1, icon: 136185, isHelpful: true };
    const SHARPEN: SpellDefinition = { id: 2828, name: "Sharpen Blade", rank: 1, icon: 135248, isHelpful: true };
    const RITUAL: SpellDefinition = { id: 29893, name: "Ritual of Souls", rank: 1, icon: 136194, isHelpful: true };
    let world!: World;

    /** Adds a spell in the table as this type, on the tab of the type. */
    function addAs(spellId: number, type: string): void {
        const { box, reminderType, add } = findAddRowOf(world, type === LOW_REAGENT ? "Consumables" : "Buffs");
        world.pickFromMenu(reminderType, type);
        box.text = string.format("%d", spellId);
        add.scripts.OnClick!(add);
        world.advance(0.5);
    }

    beforeEach(() => {
        world = createWorld((state) => {
            playAs(state, WARRIOR);
            for (const spell of [DEMON_SKIN, SHARPEN, RITUAL]) learnSpell(state, spell);
            state.bars[1] = DEMON_SKIN.id;
            state.bars[2] = SHARPEN.id;
            state.bars[3] = RITUAL.id;
            state.reagentTexts[RITUAL.id] = "Soul Shard";
            state.itemIds["Soul Shard"] = 6265;
            state.bags[6265] = 1;
        });
        world.advance(1);
        toggleTable();
    });

    it("lights an added buff that is not on the player, and not once it is", () => {
        addAs(DEMON_SKIN.id, "Missing buff");
        expect(world.glowsOn(1)).toBe(1);
        world.state.auras.push(world.makeAura(DEMON_SKIN.name, DEMON_SKIN.id, 1800));
        world.fire("UNIT_AURA", "player");
        world.advance(1);
        expect(world.glowsOn(1)).toBe(0);
    });

    it("lights an added weapon buff while the weapon has no temporary enchant", () => {
        world.state.equippedItems[16] = 1234;
        addAs(SHARPEN.id, "Weapon buff");
        expect(world.glowsOn(2)).toBe(1);
    });

    it("lights an added spell whose reagent, named in its tooltip, runs low, in a town", () => {
        world.state.isResting = true;
        addAs(RITUAL.id, LOW_REAGENT);
        expect(world.glowsOn(3)).toBe(1);
        // Named as the rows of the lists: the reagent its tooltip names, then the spell
        expect(findLabel(world, "Soul Shard (Ritual of Souls)")).toBeDefined();
        world.state.bags[6265] = 20;
        world.fire("BAG_UPDATE_DELAYED");
        world.advance(0.5);
        expect(world.glowsOn(3)).toBe(0);
    });
});

describe("the old rank of a spell, switched off in the table", () => {
    it("is not reminded of any more", () => {
        const world = createWorld((state) => {
            playAs(state, PRIEST);
            for (const spell of [SMITE_RANK_1, SMITE_RANK_2]) learnSpell(state, spell);
            state.bars[1] = SMITE_RANK_1.id;
        });
        world.advance(3);
        expect(world.glowsOn(1)).toBe(1);
        toggleTable();
        const row = findLabel(world, "Smite")!.parent;
        const enabled = world.frames.filter((frame) => frame.parent === row && frame.frameType === "CheckButton")[1]!;
        enabled.isChecked = false;
        enabled.scripts.OnClick!(enabled);
        world.advance(0.5);
        expect(world.glowsOn(1)).toBe(0);
        expect((world.getSavedSettings()?.enabledRanks as Record<string, boolean>).Smite).toBe(false);
    });
});

describe("a buff of the list whose ID the player fixed", () => {
    it("is looked for by the new ID: its button glows", () => {
        const INNER_FIRE_HERE: SpellDefinition = { id: 999588, name: INNER_FIRE_NAME, rank: 1, icon: 135926, isHelpful: true };
        const world = createWorld(
            (state) => {
                playAs(state, PRIEST);
                learnSpell(state, INNER_FIRE_HERE);
                state.bars[3] = INNER_FIRE_HERE.id;
            },
            { isTableAdvanced: true },
        );
        world.advance(1);
        expect(world.glowsOn(3)).toBe(0);
        SlashCmdList["GLOWINGBARS"]!("", undefined as never);
        showUnlearned(world, "Buffs");
        // The buff of the list (588); the learned spell of the same name has a row of its own, as an old rank may
        const boxes = world.frames.filter((frame) => frame.frameType === "EditBox" && frame.isShown && frame.text === "588");
        expect(boxes.length).toBe(1);
        const box = boxes[0]!;
        box.text = "999588";
        box.scripts.OnEditFocusLost!(box);
        world.advance(1);
        expect(world.glowsOn(3)).toBe(1);
    });
});

describe("the IDs that cannot be changed in the table", () => {
    it("are the ranks: the box shows the ID, and a new one is not taken", () => {
        const world = createWorld((state) => {
            playAs(state, PRIEST);
            learnSpell(state, { id: 585, name: "Smite", rank: 1, icon: 135924, isHelpful: false });
            learnSpell(state, { id: 591, name: "Smite", rank: 2, icon: 135924, isHelpful: false });
        });
        SlashCmdList["GLOWINGBARS"]!("", undefined as never);
        const row = findLabel(world, "Smite")!.parent;
        const box = world.frames.filter((frame) => frame.parent === row && frame.frameType === "EditBox")[1]!;
        box.text = "585";
        box.scripts.OnEditFocusLost!(box);
        expect(world.getSavedSettings()?.idOverrides).toEqual({});
        expect(findLabel(world, "Smite")).toBeDefined();
    });

    it("are those of a spell listed on another row: it would take that row's place", () => {
        const world = createWorld((state) => {
            playAs(state, PRIEST);
            learnSpell(state, { id: 588, name: INNER_FIRE_NAME, rank: 1, icon: 135926, isHelpful: true });
            learnSpell(state, { id: 1243, name: "Power Word: Fortitude", rank: 1, icon: 135987, isHelpful: true });
        });
        SlashCmdList["GLOWINGBARS"]!("", undefined as never);
        const row = findLabel(world, INNER_FIRE_NAME)!.parent;
        const box = world.frames.filter((frame) => frame.parent === row && frame.frameType === "EditBox")[1]!;
        box.text = "1243";
        box.scripts.OnEditFocusLost!(box);
        expect(world.getSavedSettings()?.idOverrides).toEqual({});
        expect(world.notice()).toContain("Power Word: Fortitude is already in the list.");
        expect(box.text).toBe("588");
    });
});

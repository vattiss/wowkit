// What the addon draws and prints: frames, the chat window, and the game's Settings panel (which
// records what the addon registered, so a test can press a checkbox by calling its setter).
import { defineGlobals, defineNamespace, defineValues } from "./define";
import { createInertObject, type FakeFrame, type FrameRegistry } from "./frames";

/** A checkbox or dropdown the addon registered in the Settings panel. */
export interface ProxySetting {
    defaultValue: unknown;
    // The addon's own functions: called without a self
    get: (this: void) => unknown;
    set: (this: void, value: unknown) => void;
}

/** A line of the list a button opened. */
export interface FakeMenuChoice {
    label: string;
    isChosen: (this: void) => boolean;
    choose: (this: void) => void;
}

/** The game's color picker: it keeps what the addon set it up with, and answers with the color a test picks. */
export interface FakeColorPicker {
    info: ColorPickerInfo | undefined;
    pickedColor: [number, number, number];
    SetupColorPickerAndShow(info: ColorPickerInfo): void;
    GetColorRGB(): LuaMultiReturn<[number, number, number]>;
}

function createColorPicker(): FakeColorPicker {
    const picker: FakeColorPicker = {
        info: undefined,
        pickedColor: [1, 1, 1],
        SetupColorPickerAndShow(info) {
            picker.info = info;
        },
        GetColorRGB() {
            return $multi(picker.pickedColor[0], picker.pickedColor[1], picker.pickedColor[2]);
        },
    };
    return picker;
}

/** The chat window: what the addon adds to it are the lines of the chat. */
function createChatFrame(frames: FrameRegistry, chat: string[]): FakeFrame {
    const frame = frames.create("Frame", "DEFAULT_CHAT_FRAME");
    (frame as unknown as { AddMessage: (this: void, self: unknown, text: string) => void }).AddMessage = (_self, text) => {
        chat.push(text);
    };
    return frame;
}

/** The game's tooltip: it knows which frame it was last shown for. */
function createGameTooltip(frames: FrameRegistry): FakeFrame {
    const tooltip = frames.create("GameTooltip", "GameTooltip");
    let owner: unknown;
    const methods = tooltip as unknown as {
        SetOwner: (this: void, self: unknown, frame: unknown) => void;
        IsOwned: (this: void, self: unknown, frame: unknown) => boolean;
    };
    methods.SetOwner = (_self, frame) => {
        owner = frame;
    };
    methods.IsOwned = (_self, frame) => owner === frame;
    return tooltip;
}

/** Where the minimap's middle is on the screen, and how wide it is, as the game draws it by default (top right). */
export const MINIMAP_CENTER = { x: 1800, y: 950 };
const MINIMAP_WIDTH = 140;

function createMinimap(frames: FrameRegistry): FakeFrame {
    const minimap = frames.create("Frame", "Minimap");
    minimap.width = MINIMAP_WIDTH;
    minimap.height = MINIMAP_WIDTH;
    (minimap as unknown as { GetCenter: (this: void) => LuaMultiReturn<[number, number]> }).GetCenter = () =>
        $multi(MINIMAP_CENTER.x, MINIMAP_CENTER.y);
    return minimap;
}

export function installUi(frames: FrameRegistry, chat: string[]): void {
    defineValues({
        CreateFrame: (frameType: string, name?: string, parent?: FakeFrame, template?: string) =>
            frames.create(frameType, name, parent, template),
        // The game's text for a cast refused because a stronger buff of its kind is up (UI_ERROR_MESSAGE)
        SPELL_FAILED_AURA_BOUNCED: "A more powerful spell is already active",
        // The game's root frames
        UIParent: frames.create("Frame", "UIParent"),
        Minimap: createMinimap(frames),
        RaidWarningFrame: frames.create("Frame", "RaidWarningFrame"),
        DEFAULT_CHAT_FRAME: createChatFrame(frames, chat),
        GameTooltip: createGameTooltip(frames),
        // The game's words for a realm's ruleset
        GDAPI_REALMTYPE_NORMAL: "Normal",
        GDAPI_REALMTYPE_PVP: "PvP",
        GDAPI_REALMTYPE_RP: "RP",
        GDAPI_REALMTYPE_PVP_RP: "RP PvP",
        GUILD_PLAYSTYLE_HARDCORE: "Hardcore",
        // Slash commands: the addon adds its handlers here
        SlashCmdList: {},
        // The frames that Escape closes
        UISpecialFrames: [],
        ColorPickerFrame: createColorPicker(),
        Enum: {
            SpellBookSpellBank: { Player: 0, Pet: 1 },
            SpellBookItemType: { None: 0, Spell: 1, FutureSpell: 2, PetAction: 3, Flyout: 4 },
            WeaponSlot: { MainHand: 0, OffHand: 1, Ranged: 2 },
            ItemEnchantType: { None: 0, Permanent: 1, Temporary: 2, Imbue: 3 },
            ItemClass: { Weapon: 2 },
            PowerType: { Mana: 0, Rage: 1, Focus: 2, Energy: 3, ComboPoints: 4 },
            LuaCurveType: { Linear: 0, Step: 1, Cosine: 2 },
            TooltipDataType: { Item: 0, Spell: 1 },
            EditModeSystem: { CooldownViewer: 20 },
            EditModeLayoutType: { Preset: 0, Account: 1, Character: 2, Override: 3 },
            EditModeCooldownViewerSetting: { VisibleSetting: 6 },
            CooldownViewerVisibleSetting: { Always: 0, InCombat: 1, Hidden: 2 },
            GameRule: { HardcoreRuleset: 1001, PvPRuleset: 1002, RPRuleset: 1003 },
        },
    });

    // The addon writes to the chat with print
    defineGlobals({
        EnumerateFrames: (frame) =>
            frames.all[frame === undefined ? 0 : frames.all.indexOf(frame as unknown as FakeFrame) + 1] as unknown as Frame | undefined,
        GetCurrentKeyBoardFocus: () => frames.focused as unknown as Frame | undefined,
        print: (...args: unknown[]) => {
            chat.push(args.map((arg) => tostring(arg)).join(" "));
        },
        CreateSettingsListSectionHeaderInitializer: () => createInertObject<SettingsInitializer>(),
    });

    defineValues({ MinimalSliderWithSteppersMixin: { Label: { Right: 3 } } });
    defineNamespace<typeof Settings>("Settings", {
        VarType: { Boolean: "boolean", Number: "number", String: "string" },
        RegisterVerticalLayoutCategory: () => $multi(createInertObject<SettingsCategory>(), createInertObject<SettingsLayout>()),
        RegisterCanvasLayoutCategory: () => createInertObject<SettingsCategory>(),
        RegisterCanvasLayoutSubcategory: () => createInertObject<SettingsCategory>(),
        RegisterVerticalLayoutSubcategory: () => $multi(createInertObject<SettingsCategory>(), createInertObject<SettingsLayout>()),
        RegisterAddOnCategory: () => undefined,
        CreateCheckbox: () => createInertObject<SettingsInitializer>(),
        CreateDropdown: (_category, _setting, options) => {
            // The game asks for the options when the menu opens; asking once catches mistakes in them
            options();
            return createInertObject<SettingsInitializer>();
        },
        CreateSliderOptions: () => createInertObject<SettingsSliderOptions>(),
        CreateSlider: () => createInertObject<SettingsInitializer>(),
        CreateControlTextContainer: () => {
            const entries: [string, string][] = [];
            return {
                Add(value: string, label: string) {
                    entries.push([value, label]);
                },
                GetData() {
                    return entries;
                },
            };
        },
        // No CreateColorSwatch: like a client without color swatches, the addon skips them
    });
}

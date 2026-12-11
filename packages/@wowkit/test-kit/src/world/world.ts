// A fresh game with the addon loaded and logged in: what a test starts from. `setup` shapes the
// character before the addon sees it; afterwards the test plays through events and time.
import { config } from "../config";
import { createClock } from "./clock";
import { createClientState, type ClientState, type FakeAura } from "./client-state";
import { clearGlobal, readGlobal, defineValues } from "./define";
import { createFrameRegistry, type FakeFrame } from "./frames";
import { isShownThroughMasks, setMasksRefused } from "./frame-parts";
import { installClock } from "./install-clock";
import { installCurves } from "./install-curves";
import { insertLink, installCursor } from "./install-cursor";
import { installActionBars, installAuras, installLateAddonButtons } from "./install-bars-and-auras";
import { installItems } from "./install-items";
import { installTalents } from "./install-talents";
import { installTooltips, type TooltipKind } from "./install-tooltips";
import { installSpells } from "./install-spells";
import { installUi, type FakeMenuChoice } from "./install-ui";
import { readChoiceList } from "./choice-list";
import { installUnits } from "./install-units";

/** A row of the settings window. */
type OptionFake = FakeFrame & { optionVariable?: string; optionLabel?: string; applyOption?: (this: void, value?: unknown) => void };

export interface World {
    /** The character, its spells, bars, auras, party and bags; change it and the addon sees the change. */
    state: ClientState;
    /** The lines the addon printed to the chat window. */
    chat: string[];
    /** The sounds the addon played. */
    sounds: number[];
    /** The checkboxes and dropdowns the addon put in the Settings panel, by variable name. */
    /** Sets a checkbox or dropdown of the options page, the way the player's click does: "showWeapon", "buff_InnerFire". */
    setOption(name: string, value: unknown): void;
    /** Does the settings window have this control? */
    hasOption(name: string): boolean;
    /** Opens the settings window, as a player would. */
    openOptions(): void;
    /** A click on the button of the row with this label; an error when the row is not there now. */
    clickOption(label: string): void;
    isOptionShown(label: string): boolean;
    frames: FakeFrame[];
    /** Clicks a button that opens a list of choices, and answers with the list. */
    openMenu(button: FakeFrame): FakeMenuChoice[];
    /** Does the list opened last scroll? */
    isMenuScrolling(): boolean;
    /** Clicks a button that opens a list of choices, and picks the one with this label. */
    pickFromMenu(button: FakeFrame, label: string): void;
    /** A game event, delivered to every frame that listens for it. */
    fire(event: string, ...args: unknown[]): void;
    /** Moves time forward; timers and the addon's regular tick run on the way. */
    advance(seconds: number): void;
    /** A buff that lasts `secondsLeft` more seconds from now. */
    makeAura(name: string, spellId: number, secondsLeft: number, sourceUnit?: string): FakeAura;
    /** How many glows are showing on action button 1..12 (of the main bar, or of another bar: "MultiBar6"). */
    glowsOn(button: number, bar?: string): number;
    /**
     * How many glows are showing on the button of this name: the spell alerts, and the ring a glow draws on a round button;
     * made in the button, or anchored to it (the glow of a gamepad button is beside it).
     */
    glowsOnFrame(name: string): number;
    /**
     * The opacity of the glows showing on action button 1..12 (a glow faded by a hidden value is 0 or 1; one its masks keep
     * dark, a gate shut, is 0).
     */
    glowAlphasOn(button: number): number[];
    /** The text of the notice at the top of the screen; empty when it is not showing. */
    notice(): string;
    /** The lines the addon adds to the tooltip of a spell or an item (the player points at it); an ID of undefined is a tooltip without one. */
    tooltipLines(kind: TooltipKind, id: number | undefined): string[];
    /** What the addon keeps in the character's saved variables. */
    getSavedSettings(): Record<string, unknown> | undefined;
    /** What the addon keeps in the account's saved data (## SavedVariables). */
    getAccountSaved(): Record<string, unknown> | undefined;
    findFrame(matches: (frame: FakeFrame) => boolean): FakeFrame | undefined;
    /** Drags a spell or an item onto the frame and lets go there. */
    dropOnto(frame: FakeFrame, held: NonNullable<ClientState["cursor"]>): void;
    /** Drags the button in this action slot off its bar (the game takes it out of the slot) onto the frame, and lets go there. */
    dragFromBar(slot: number, frame: FakeFrame): void;
    /** Shift-clicks a spell or an item (its link), as into the chat. */
    shiftClickLink(link: string): void;
}

/** Do the masks on the glow's art keep it dark (a gate shut, see glow-gate.utils)? */
function isMaskedDark(glow: FakeFrame): boolean {
    const art = [glow.ProcStartFlipbook, glow.ProcLoopFlipbook].filter((each) => each !== undefined);
    return art.length > 0 && !art.every((each) => isShownThroughMasks(each!));
}

function loadAddon(): void {
    const [chunk, error] = loadfile(config.addonPath);
    if (chunk === undefined) throw new Error(`cannot load the addon from "${config.addonPath}": ${error}`);
    // The game runs each addon file with (addonName, addonTable)
    (chunk as (...args: unknown[]) => unknown)(config.addonName, {});
}

/**
 * Settings every world of this run starts with, unless a test gives its own: WOWKIT_TEST_SETTINGS="key=true,other=3", to run
 * every spec again with a switch on (a new engine behind it does all the old one did).
 */
function readRunSettings(): Record<string, unknown> {
    const settings: Record<string, unknown> = {};
    const text = os.getenv("WOWKIT_TEST_SETTINGS") ?? "";
    for (const [key, value] of string.gmatch(text, "([%w_]+)=([^,]+)")) {
        settings[key!] = value === "true" ? true : value === "false" ? false : (tonumber(value) ?? value);
    }
    return settings;
}

/** The frames of the last world: their names are globals, which the next world takes away (a frame only it made stays gone). */
let lastFrames: FakeFrame[] = [];

export function createWorld(
    setup: (state: ClientState) => void,
    savedSettings?: Record<string, unknown>,
    options: { startAt?: number; isReload?: boolean; isNewCharacter?: boolean } = {},
): World {
    for (const frame of lastFrames) if (frame.name !== undefined) clearGlobal(frame.name);
    clearGlobal(config.savedVariables);
    if (config.accountVariables !== "") clearGlobal(config.accountVariables);
    // The notice area of the earlier world is gone with its frames
    clearGlobal("WowkitNotices");
    // What the game loaded from the character's file before the addon started: a character that played before
    // The welcome window is its own spec's: in the others its scan would light the buttons
    // A new character has nothing saved yet
    if (options.isNewCharacter !== true) {
        defineValues({
            [config.savedVariables]: { isWelcomeDone: true, isCooldownChoiceSeen: true, ...readRunSettings(), ...savedSettings },
        });
    }
    const state = createClientState();
    setup(state);
    // What the game loaded from the account's file: an account that played before
    if (state.accountSaved !== undefined && config.accountVariables !== "") defineValues({ [config.accountVariables]: state.accountSaved });
    const clock = createClock(options.startAt);
    const frames = createFrameRegistry();
    setMasksRefused(false);
    lastFrames = frames.all;
    const chat: string[] = [];
    const sounds: number[] = [];

    installClock(clock);
    installUnits(state);
    installSpells(state);
    installUi(frames, chat);
    let isMenuScrolling = false;
    const listOptions = (variable: string) =>
        frames.all.filter((frame) => (frame as OptionFake).optionVariable === variable) as OptionFake[];
    const findOption = (variable: string) => {
        const found = listOptions(variable);
        if (found.length === 0) throw new Error(`the settings window has no control "${variable}"`);
        if (found.length > 1) throw new Error(`two controls have the name "${variable}"`);
        return found[0]!;
    };
    const openMenu = (button: FakeFrame) => {
        const list = readChoiceList(frames.all, button);
        isMenuScrolling = list.isScrolling;
        return list.choices;
    };
    installActionBars(state, frames);
    installAuras(state);
    installItems(state, sounds);
    installCursor(state);
    const tooltips = installTooltips();
    installCurves(state);
    installTalents(state);

    loadAddon();
    frames.fire("ADDON_LOADED", config.addonName, false);
    frames.fire("PLAYER_LOGIN");
    frames.fire("PLAYER_ENTERING_WORLD", options.isReload !== true, options.isReload === true);
    clock.advance(1);
    // A bar addon that makes its buttons after the addon's first map of the bars
    installLateAddonButtons(state, frames);

    return {
        state,
        chat,
        sounds,
        setOption(name, value) {
            findOption(`${config.addonName}_${name}`).applyOption!(value);
        },
        hasOption: (name) => listOptions(`${config.addonName}_${name}`).length > 0,
        openOptions() {
            SlashCmdList["GLOWINGBARS"]!("settings", undefined as never);
            this.advance(1);
        },
        clickOption(label) {
            const row = frames.all.find((frame) => (frame as OptionFake).optionLabel === label) as OptionFake | undefined;
            if (row === undefined || !row.isShown) throw new Error(`the settings window does not show "${label}"`);
            row.applyOption!();
        },
        isOptionShown: (label) => frames.all.some((frame) => (frame as OptionFake).optionLabel === label && frame.isShown),
        frames: frames.all,
        openMenu: (button) => openMenu(button),
        isMenuScrolling: () => isMenuScrolling,
        pickFromMenu: (button, label) => {
            const choice = openMenu(button).find((listed) => listed.label === label);
            if (choice === undefined) throw new Error(`the list has no choice "${label}"`);
            choice.choose();
        },
        fire: (event, ...args) => frames.fire(event, ...args),
        dropOnto: (frame, held) => {
            state.cursor = held;
            frame.scripts.OnReceiveDrag?.(frame);
        },
        dragFromBar: (slot, frame) => {
            PickupAction(slot);
            frame.scripts.OnReceiveDrag?.(frame);
        },
        shiftClickLink: (link) => insertLink(link),
        advance: (seconds) => clock.advance(seconds),
        makeAura: (name, spellId, secondsLeft, sourceUnit) => ({
            name,
            spellId,
            expirationTime: clock.getNow() + secondsLeft,
            duration: secondsLeft,
            sourceUnit,
        }),
        glowsOn(button, bar = "Action") {
            return this.glowsOnFrame(`${bar}Button${button}`);
        },
        glowsOnFrame(name) {
            const buttonFrame = readGlobal(name);
            return frames.all.filter(
                (frame) =>
                    (frame.parent === buttonFrame || frame.anchor === buttonFrame) &&
                    (frame.template === "ActionButtonSpellAlertTemplate" || frame.frameType === "Frame") &&
                    frame.isShown,
            ).length;
        },
        glowAlphasOn(button) {
            const buttonFrame = readGlobal(`ActionButton${button}`);
            return frames.all
                .filter((frame) => frame.parent === buttonFrame && frame.template === "ActionButtonSpellAlertTemplate" && frame.isShown)
                .map((frame) => (isMaskedDark(frame) ? 0 : frame.alpha));
        },
        tooltipLines: (kind, id) => tooltips.show(kind, id),
        notice() {
            const shared = readGlobal("WowkitNotices") as { frame: FakeFrame; text: FakeFrame } | undefined;
            return shared?.frame.isShown ? (shared.text.text ?? "") : "";
        },
        getSavedSettings: () => readSavedSettings(),
        getAccountSaved: () =>
            config.accountVariables !== "" ? (readGlobal(config.accountVariables) as Record<string, unknown> | undefined) : undefined,
        findFrame: (matches) => frames.all.find((frame) => matches(frame)),
    };
}

/**
 * A /reload: the addon logs out and is loaded again, with what it saved and the game as it was. The game's clock goes on
 * from where it was (GetTime counts on through a reload).
 */
export function reloadWorld(world: World): World {
    world.fire("PLAYER_LOGOUT");
    const saved = (readGlobal(config.savedVariables) as Record<string, unknown> | undefined) ?? {};
    const account = world.getAccountSaved();
    const old = world.state;
    const now = GetTime();
    return createWorld(
        (state) => {
            Object.assign(state, old);
            state.accountSaved = account;
        },
        saved,
        { startAt: now, isReload: true },
    );
}

/**
 * The character's saved settings, with those of the profile it uses and its own the account keeps (an addon that keeps its
 * settings in profiles in the account's data: `profiles[name]`, the character's `profileName`, `characters[GUID]`):
 * the settings as one set, as the addon sees them.
 */
function readSavedSettings(): Record<string, unknown> | undefined {
    const character = readGlobal(config.savedVariables) as Record<string, unknown> | undefined;
    if (character === undefined || config.accountVariables === "") return character;
    const account = readGlobal(config.accountVariables) as
        | {
              profiles?: Record<string, Record<string, unknown> | undefined>;
              characters?: Record<string, Record<string, unknown> | undefined>;
          }
        | undefined;
    const profile = account?.profiles?.[character.profileName as string];
    // The character's own settings the account keeps under its GUID
    const own = account?.characters?.[UnitGUID("player") ?? ""];
    if (profile === undefined && own === undefined) return character;
    return { ...profile, ...character, ...own };
}

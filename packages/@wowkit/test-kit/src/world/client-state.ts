// What the fake game currently is: the character, its spells and action bars, the auras on it, the
// party, the bags. A test fills in the parts it needs; the install-*.ts files answer the game's API
// from this state, so changing it in the middle of a test changes what the addon sees.
import { createAuraSecrecy, type AuraSecrecy } from "./aura-secrecy";

export interface CharacterClass {
    name: string;
    token: string;
    id: number;
}

export interface SpellDefinition {
    id: number;
    name: string;
    rank: number;
    icon: number;
    /** Milliseconds; instant when not given. */
    castTimeMs?: number;
    /** Yards; 0 is a melee spell. Not given: no range (a self-cast). */
    maxRange?: number;
    /** Yards; nearer than this the spell is out of range (Feral Charge's dead zone). Not given: 0. */
    minRange?: number;
    /** Cast on enemies. */
    isHarmful?: boolean;
    /** Cast on friends. */
    isHelpful?: boolean;
    /** The spell's base cooldown in seconds. */
    cooldownSeconds?: number;
    /** The spell's description text (the heal size is read from it). */
    description?: string;
}

/** A buff on a character. `expirationTime` is on the game's clock (see World.makeAura). */
export interface FakeAura {
    name: string;
    spellId: number;
    expirationTime: number;
    /** How long it lasts in all (0: unknown, as the game gives for one without an end). */
    duration?: number;
    sourceUnit?: string;
    /** "Magic", "Curse", "Disease", "Poison". */
    dispelName?: string;
    isStealable?: boolean;
    stacks?: number;
}

/** The target of the player. */
export interface FakeTarget {
    name: string;
    level: number;
    /** An enemy (hostile); otherwise a friend. */
    isEnemy: boolean;
    isDead?: boolean;
    /** Health in percent. */
    health: number;
    /** How far it is. */
    yards: number;
    /** "Undead", "Mechanical"...; hidden when not given (as the client does for NPCs). */
    creatureType?: string;
    /** The creature type's ID, the same in every client language (3 demon, 6 undead); none: the game names none, or hides it. */
    creatureTypeId?: number;
    classification?: string;
    /** Its debuffs; the player's own have sourceUnit "player". */
    debuffs: FakeAura[];
    buffs: FakeAura[];
    /** The spell it is casting now. */
    castingSpell?: string;
    isCastShielded?: boolean;
    /** It attacks the player (the player has aggro). */
    isAttackingPlayer?: boolean;
}

export interface FakePartyMember {
    name: string;
    classToken: string;
    power: number;
    auras: FakeAura[];
    isDead?: boolean;
    isOutOfRange?: boolean;
}

export interface FakeEnchant {
    enchantID: number;
    remainingTimeMs: number;
}

/** The numbers the game uses for the kinds of power. */
export const POWER = { Mana: 0, Rage: 1, Energy: 3 };

export interface ClientState {
    character: CharacterClass;
    /** Every spell that exists in the test, learned or not. */
    spells: { [spellId: number]: SpellDefinition | undefined };
    knownSpells: { [spellId: number]: true | undefined };
    /** Items on the action buttons (slot -> item ID), as a rogue keeps the poisons. */
    barItems: { [slot: number]: number | undefined };
    /** Action slot (1-12 for the main bar) -> the spell on it. */
    bars: { [slot: number]: number | undefined };
    /** The macros on the bars, by action slot: the text, and the spell the game says the macro casts. */
    barMacros: { [slot: number]: { body: string; spellId?: number; name?: string; isShowingItem?: boolean; icon?: number } | undefined };
    /** A spell asked for by name answers with its first rank, not its highest. */
    isFirstRankByName: boolean;
    /** The buffs on the player, in the order the game lists them. */
    auras: FakeAura[];
    isInCombat: boolean;
    /** The other addons that are loaded, by name. */
    loadedAddons: { [name: string]: boolean | undefined };
    /** The client's options that were set, by name. */
    cvars: { [name: string]: boolean | undefined };
    /** The buffs the Cooldown Manager has an icon for. */
    trackedBuffs: {
        spellId: number;
        isActive: boolean;
        /** The icon answers IsActive with a secret value (the game hides it from addon code). */
        isActiveSecret?: boolean;
        unit?: string;
        isInSpellsTab?: boolean;
        isOwnBuff?: boolean;
        isOnCooldown?: boolean;
        iconAlpha?: number;
        /** How transparent the icon shows, its window's Opacity and fading in: 1, unless the test says so. */
        effectiveAlpha?: number;
        isDrawn?: boolean;
        /** A bar in Tracked Bars, not an icon in Tracked Buffs. */
        isBar?: boolean;
        /** The stacks of the aura the icon keeps (a plain number, or a secret one: see createSecretNumber). */
        applications?: number;
        /** The aura the icon keeps is all secret: nothing of it can be read. */
        isAuraDataSecret?: boolean;
    }[];
    /** The spells linked to an entry of the Cooldown Manager, by its cooldown ID. */
    linkedSpells: { [cooldownId: number]: number[] | undefined };
    /** What Blizzard offers in the Cooldown Manager's Tracked Buffs. */
    /** Blizzard's list of the Cooldown Manager; `isKnown` false: the spell that gives it is not learned yet (by default it is). */
    buffCatalog: { spellId: number; isHiddenByDefault: boolean; isInSpellsTab?: boolean; isKnown?: boolean }[];
    /** The saved layouts of the Cooldown Manager, as the addon reads them; undefined: none yet. */
    layoutData: { [field: number]: unknown } | undefined;
    /** Blizzard's layout of the Cooldown Manager for the character's spec. */
    viewerLayout: number;
    /** Have the saved layouts of the Cooldown Manager loaded? */
    isViewerDataLoaded: boolean;
    /** Is Blizzard's Cooldown Manager settings window open? */
    isViewerSettingsShown: boolean;
    /** How often the layouts of the Cooldown Manager were saved. */
    viewerSaves: number;
    /** The last opacity given to the windows of the Cooldown Manager. */
    viewerAlpha: number | undefined;
    /** The last alpha of each window of the Cooldown Manager, by its frame name. */
    windowAlphas: { [viewer: string]: number | undefined };
    /** The windows that are not on the screen, by frame name: Hidden in Edit Mode, say. */
    hiddenViewers: string[];
    /** The layouts Edit Mode keeps, without the presets; the active one counts after the two presets. */
    editModeLayouts: EditModeLayouts;
    editModeSaves: number;
    reloads: number;
    /** In combat the game hides the auras: the list comes back empty. */
    areAurasHidden: boolean;
    /** How the client hides auras from addon code beyond that: in a dungeon, a raid, a fight (see aura-secrecy.ts). */
    auraSecrecy: AuraSecrecy;
    /** In combat the game hides the spell cooldowns: no answer. */
    areCooldownsHidden: boolean;
    /** The player is dead or a ghost. */
    isPlayerDead: boolean;
    /** In a dungeon the game may keep secret who a unit is: UnitIsUnit answers with a secret value. */
    areUnitsSecret: boolean;
    /** The spells of the stance bar (forms, a paladin's auras), the first stance first. */
    /** The mana a spell costs now, by spell ID; not given: the game names no cost. */
    spellCosts: { [spellId: number]: number | undefined };
    isAfk: boolean;
    stances: number[];
    /** The spell of the stance the player is in. */
    activeStance: number | undefined;
    /** The spell on the class button of the gamepad bars (the paladin's aura, picked from a flyout). */
    gamepadClassSpell: number | undefined;
    /** What the game loaded from the account's file (## SavedVariables); undefined: the first run. */
    accountSaved: Record<string, unknown> | undefined;
    /** Bartender4 is loaded: its first two bars (BT4Button1 to 24, on the action slots 1 to 24). */
    hasBartender: boolean;
    /** Dominos is loaded: its bars 2 and 3 (DominosActionButton13 to 24, MultiBarRightActionButton1 to 12, slots 13 to 36). */
    hasDominos: boolean;
    /**
     * EllesmereUI is loaded: its Action Bar 2 (EABButton61 to 72, slots 61 to 72) and its bar 9 (EABButton13 to 24, slots
     * 13 to 24), made one second after the login, as EllesmereUI makes them after the addon's first map of the bars.
     */
    hasEllesmere: boolean;
    /** ElvUI is loaded: its bar 6 (ElvUI_Bar6Button1 to 12, slots 61 to 72: Action Bar 2) and its bar 2 (slots 13 to 24, of no Blizzard bar). */
    hasElvUI: boolean;
    /** DaylightUI is loaded: its bar 2 (DaylightUIBar2Button1 to 12, on Action Bar 2's slots 61 to 72). */
    hasDaylight: boolean;
    /** The points spent in each of the three talent trees (a paladin's Holy, Protection, Retribution). */
    talentPoints: number[];
    /** Talents learned that name a spell (Improved Shadow Word: Pain), and their ranks; they count in no tree. */
    talents?: { spellId: number; rank: number }[];
    /** The names the client gives the class's three talent trees (the trait tree's groups, left to right); none: it names none. */
    talentTreeNames?: string[];
    isResting: boolean;
    /** On a mount: the reminders keep quiet. */
    isMounted: boolean;
    /** Flying on a flight path. */
    isOnTaxi: boolean;
    /** The sound files the game finds. */
    soundFiles: string[];
    /** The sound files the addon played. */
    playedSoundFiles: string[];
    /** Inventory slot (16 main hand, 17 off hand) -> the imbue on it (a rogue's poison, a shaman's imbue, a Firestone). */
    enchants: { [slot: number]: FakeEnchant | undefined };
    /** Inventory slot -> the temporary enchant on it (a stone, an oil): on Forever beside the imbue. */
    temporaryEnchants: { [slot: number]: FakeEnchant | undefined };
    /** The client gives no answer about weapon enchants (reads fail), as it sometimes does. */
    areEnchantReadsBroken: boolean;
    /** In a fight the client may keep the list of a weapon's enchants secret (C_Item.GetWeaponEnchantInfo). */
    isEnchantListSecret: boolean;
    equippedItems: { [slot: number]: number | undefined };
    /** Spells that cannot be cast right now (no rage, no mana). */
    unusableSpells: { [spellId: number]: true | undefined };
    /** party1, party2... in this order. */
    party: FakePartyMember[];
    isInRaid: boolean;
    /** The player's role in the group, as UnitGroupRolesAssigned answers it ("TANK", "HEALER", "DAMAGER"); none: "NONE". */
    groupRole?: string;
    bags: { [itemId: number]: number | undefined };
    /** The reagent named in a spell's tooltip. */
    reagentTexts: { [spellId: number]: string | undefined };
    /** A cooldown only a spell's tooltip names, as its right text ("6 sec cooldown"). */
    tooltipCooldowns: { [spellId: number]: string | undefined };
    /** Item IDs by name, for an item the addon counts by its name. */
    itemIds: { [name: string]: number | undefined };
    /** What the player drags: a spell from the spellbook, or an item from the bags (with its link); none, undefined. */
    cursor?: { type: "spell"; spellId: number } | { type: "item"; itemId: number; link?: string };
    /** Where the mouse is on the screen (GetCursorPosition), in pixels from the bottom left. */
    cursorPosition?: { x: number; y: number };
    /** The player holds Shift down (IsShiftKeyDown). */
    isShiftDown?: boolean;
    /** The player holds Ctrl down (IsControlKeyDown). */
    isControlDown?: boolean;
    /** The spell an item casts when it is used (an elixir's use spell), by item ID. */
    itemUseSpells: { [itemId: number]: number | undefined };
    /** The cooldowns of the items (a trinket's), by item ID: when they started and how long they are. */
    itemCooldowns: { [itemId: number]: { start: number; duration: number } | undefined };
    itemNames: { [itemId: number]: string | undefined };
    /** The items the addon asked the client to load, in order (C_Item.RequestLoadItemDataByID). */
    itemLoadRequests: number[];
    level: number;
    /** The realm's name, as GetRealmName gives it; "Forever" when not given (Forever's client may give none). */
    realm?: string;
    /** The player's GUID, one of its own for each character; "Player-1-00000001" when not given. */
    playerGuid?: string;
    /** The player's name, the first answer of UnitName; "Me" when not given. */
    playerName?: string;
    /** The player's surname (Forever's second name), the second answer of UnitName; none when not given. */
    surname?: string;
    /** The game rules on (Forever's realm ruleset: "PvPRuleset", "RPRuleset", "HardcoreRuleset"); no C_GameRules when not given. */
    activeGameRules?: string[];
    /** The race: its ID (4 Night Elf) and the client's race file name. */
    race: { id: number; file: string };
    target: FakeTarget | undefined;
    /** The player's health in percent. */
    health: number;
    /** In combat the game hides the player's health (and mana): the reads come back empty. */
    isHealthHidden: boolean;
    mana: { current: number; max: number };
    energy: number;
    comboPoints: number;
    /** Spell ID -> when its cooldown started (game clock) and how long it lasts. */
    cooldowns: { [spellId: number]: { start: number; duration: number } | undefined };
    /** The debuffs on the player. */
    playerDebuffs: FakeAura[];
    pet: { isDead?: boolean } | undefined;
    /** The spell the player is casting now. */
    castingSpell: string | undefined;
    /** Totem slot (fire 1, earth 2, water 3, air 4) -> the totem standing in it. */
    totems: { [slot: number]: { name: string; start: number; duration: number } | undefined };
    /** The totem spells the player knows for each slot (1 fire, 2 earth, 3 water, 4 air), as GetMultiCastTotemSpells gives them. */
    totemSpells: { [slot: number]: number[] | undefined };
    /** In a fight the client hides the totem slots: GetTotemInfo answers with secrets. */
    areTotemsHidden: boolean;
    /** Blizzard's totem frame is there (it sees the hidden slots); an addon may take it away. */
    hasTotemFrame: boolean;
    /** An empty slot says it has a totem, with no name and no duration, as the client does once a slot had one. */
    areEmptyTotemSlotsKept: boolean;
    /** How many enemies around fight the player (nameplate1, nameplate2...). */
    nameplates: number;
}

/** The member of the test's party a unit stands for: party1..4, or raid1..n in a raid (the player is none of them). */
export function findPartyMember(state: ClientState, unit: string | undefined): FakePartyMember | undefined {
    const [digit] = string.match(unit ?? "", "^party(%d)$");
    if (digit !== undefined) return state.party[tonumber(digit)! - 1];
    const [index] = string.match(unit ?? "", "^raid(%d+)$");
    return index !== undefined && state.isInRaid ? state.party[tonumber(index)! - 1] : undefined;
}

export function createClientState(): ClientState {
    return {
        character: { name: "Priest", token: "PRIEST", id: 5 },
        spells: {},
        knownSpells: {},
        barItems: {},
        bars: {},
        barMacros: {},
        isFirstRankByName: false,
        auras: [],
        isInCombat: false,
        loadedAddons: {},
        cvars: {},
        trackedBuffs: [],
        linkedSpells: {},
        buffCatalog: [],
        layoutData: undefined,
        viewerLayout: 1,
        isViewerDataLoaded: true,
        isViewerSettingsShown: false,
        viewerSaves: 0,
        viewerAlpha: undefined,
        windowAlphas: {},
        hiddenViewers: [],
        editModeLayouts: { layouts: [], activeLayout: 1 },
        editModeSaves: 0,
        reloads: 0,
        areAurasHidden: false,
        auraSecrecy: createAuraSecrecy(),
        areCooldownsHidden: false,
        isPlayerDead: false,
        areUnitsSecret: false,
        spellCosts: {},
        isAfk: false,
        stances: [],
        activeStance: undefined,
        gamepadClassSpell: undefined,
        accountSaved: undefined,
        hasBartender: false,
        hasDominos: false,
        hasEllesmere: false,
        hasElvUI: false,
        hasDaylight: false,
        talentPoints: [0, 0, 0],
        isResting: false,
        isMounted: false,
        isOnTaxi: false,
        soundFiles: [],
        playedSoundFiles: [],
        enchants: {},
        temporaryEnchants: {},
        areEnchantReadsBroken: false,
        isEnchantListSecret: false,
        equippedItems: {},
        unusableSpells: {},
        party: [],
        isInRaid: false,
        bags: {},
        reagentTexts: {},
        tooltipCooldowns: {},
        itemIds: {},
        itemUseSpells: {},
        itemCooldowns: {},
        itemNames: {},
        itemLoadRequests: [],
        level: 60,
        race: { id: 1, file: "Human" },
        target: undefined,
        health: 100,
        isHealthHidden: false,
        mana: { current: 1000, max: 1000 },
        energy: 100,
        comboPoints: 0,
        cooldowns: {},
        playerDebuffs: [],
        pet: undefined,
        castingSpell: undefined,
        totems: {},
        totemSpells: {},
        areTotemsHidden: false,
        hasTotemFrame: true,
        areEmptyTotemSlotsKept: true,
        nameplates: 0,
    };
}

export function playAs(state: ClientState, character: CharacterClass): void {
    state.character = character;
}

/** The spell exists and the character has learned it. */
export function learnSpell(state: ClientState, spell: SpellDefinition): void {
    state.spells[spell.id] = spell;
    state.knownSpells[spell.id] = true;
}

/** An enemy (a level 60 humanoid at 25 yards, full health, attacking no one) with what the test changes. */
export function targetEnemy(state: ClientState, changes: Partial<FakeTarget> = {}): FakeTarget {
    state.target = { name: "Defias Thug", level: 60, isEnemy: true, health: 100, yards: 25, debuffs: [], buffs: [], ...changes };
    return state.target;
}

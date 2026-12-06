// Settings kept in profiles, one for each character of an account: the account's saved data (## SavedVariables) holds the
// profiles by name, so a character can copy another's; each character's (## SavedVariablesPerCharacter) the name of its
// own and what is its own alone besides (what it learned as it played). Some of a character's own are kept in the account's
// data instead, under its GUID, so every character of the account can see them (the spells it added). A character saved
// before profiles gets its profile made of what it had, so nothing changes for it; a new one starts with the defaults.
//
// An older build reads only the character's data: each logout leaves a copy of the profile's settings there, and of its own
// the account keeps, as an older build kept them. At the next login the copy goes back into the profile, winning: it is the
// profile as it was, or what an older build changed meanwhile; unless the profile changed on another character since (see
// profile-revisions). Not into the account's: another character may have changed those (an added spell deleted from all).
//
// The rest of the addon sees one set of settings (SettingsStore): get and change go to the profile or to the character by
// the key.
import { OnGameEvent, type EventBus, type OnAddonLoaded } from "@wowkit/core";
import type { SavedVariablesService } from "@wowkit/wow";
import type { SettingsStore } from "./settings.service";
import { findPlayer, pickProfileName, UNKNOWN_CHARACTER, type CharacterInfo } from "./character-identity";
import { copyValue } from "./copy-value";
import { forgetRename, resolveRenames, type ProfileRenames } from "./profile-renames";
import { ABOUT_KEY, findProfileAssignments, findProfileUsers, listCharacterLabels, PROFILE_KEY, type ProfileUser } from "./profile-users";
import { COPY_REVISION_KEY, isCopyCurrent, readRevision, setRevisionName, updateRevision, type RevisionsTable } from "./profile-revisions";

/** What the account keeps of the profiles and the characters, beside whatever else the addon keeps there. */
interface AccountTable extends RevisionsTable {
    profiles?: { [name: string]: Record<string, unknown> | undefined };
    /** Each character's settings that every character may see, by its GUID. */
    characters?: { [key: string]: Record<string, unknown> | undefined };
    /** A renamed profile's old name to its new one, for a character whose own data still names it the old way. */
    renamedProfiles?: ProfileRenames;
    /** The profile a new character starts on; none: one of its own. */
    newCharacterProfile?: string;
}

/** What a character keeps: the name of its own profile, and the settings of its own besides. */
interface CharacterTable {
    profileName?: string;
}

export interface ProfiledSettingsOptions<T extends object> {
    /** The keys that are each character's own, kept in its saved data. */
    characterKeys: readonly (keyof T)[];
    /** The keys that are each character's own, kept in the account's data under its GUID, for every character to see. */
    accountCharacterKeys?: readonly (keyof T)[];
    /** Puts right what a saved value got wrong, once the values are loaded (on the settings as one set). */
    repair?: (values: T) => void;
    /** Who the player is: its settings in the account's data are kept by its GUID, its own profile named after it. */
    findCharacter?: () => CharacterInfo;
}

export class ProfiledSettingsService<T extends object> implements OnAddonLoaded, SettingsStore<T> {
    /** The character's saved table: its own settings. Bound to the saved data once loaded. */
    private character: Record<string, unknown> = {};
    /** The profile the character uses: a table of the account's saved data. */
    private profile: Record<string, unknown> = {};
    /** The account's data, and this character's own settings in it. */
    private account: AccountTable = {};
    private accountCharacter: Record<string, unknown> = {};
    private player: CharacterInfo = UNKNOWN_CHARACTER;
    /** Did this character start with no config: nothing saved, on a new profile of its own (not a copy of another's)? */
    isFreshStart = false;
    private readonly characterKeys = new LuaSet<string>();
    private readonly accountCharacterKeys = new LuaSet<string>();
    private readonly repair: ((values: T) => void) | undefined;
    private readonly findCharacter: () => CharacterInfo;
    /** Was the copy for older builds left at the logout? A setting changed after it goes into it too. */
    private hasLeftCopy = false;

    constructor(
        private readonly characterVariables: SavedVariablesService,
        private readonly accountVariables: SavedVariablesService,
        private readonly bus: EventBus,
        /** Makes the settings of a player who has none saved yet. */
        private readonly createDefaults: () => T,
        options: ProfiledSettingsOptions<T>,
    ) {
        for (const key of options.characterKeys) this.characterKeys.add(key as string);
        for (const key of options.accountCharacterKeys ?? []) this.accountCharacterKeys.add(key as string);
        this.repair = options.repair;
        this.findCharacter = options.findCharacter ?? findPlayer;
    }

    onAddonLoaded(): void {
        // Loaded and bound first, so whoever else keeps something in the account's data shares this very table
        const account = this.accountVariables.loadTable<AccountTable>() ?? {};
        this.accountVariables.bindTable(account);
        account.profiles ??= {};
        account.characters ??= {};
        const saved = this.characterVariables.loadTable<CharacterTable & Record<string, unknown>>();
        const character: CharacterTable & Record<string, unknown> = saved ?? {};
        this.player = this.findCharacter();
        // A profile renamed on another character goes by its new name
        const oldName = resolveRenames(account.profiles, account.renamedProfiles, character.profileName);
        // No profile yet (new, or saved before profiles), or its own gone: one of its own
        const isOwn = oldName !== undefined && account.profiles[oldName] !== undefined;
        // A new character (nothing saved yet) starts on the profile chosen for new characters, if there is one
        const startOn = saved === undefined ? this.findNewCharacterProfile(account) : undefined;
        const profileName = isOwn ? oldName : (startOn ?? this.createOwnProfile(account, saved === undefined));
        // A copy of the profile as it was before another character changed it is out of date; of a new one, it is the settings
        const isCopyTaken = !isOwn || isCopyCurrent(account, profileName, character[COPY_REVISION_KEY]);
        character[COPY_REVISION_KEY] = undefined;
        character.profileName = profileName;
        this.account = account;
        this.accountCharacter = account.characters[this.player.key] ??= {};
        // Who it is, for the list of every character's added spells
        const { name, surname, realm, race, className, ruleset } = this.player;
        this.accountCharacter[ABOUT_KEY] = { name, surname, realm, race, className, ruleset };
        // Which profile it is on, for every character to see: who shares a profile, and whom a delete leaves without theirs
        this.accountCharacter[PROFILE_KEY] = profileName;
        this.saveInAccount(character);
        this.character = character;
        this.profile = account.profiles[profileName] ??= {};
        this.takeIntoProfile(character, isCopyTaken);
        this.fillAndRepair();
        this.characterVariables.bindTable(character);
    }

    get<K extends keyof T>(key: K): T[K] {
        return this.findTable(key)[key as string] as T[K];
    }

    getDefault<K extends keyof T>(key: K): T[K] {
        return this.createDefaults()[key];
    }

    change<K extends keyof T>(key: K, value: T[K]): void {
        const target = this.findTable(key);
        target[key as string] = value;
        if (target === this.profile) this.markProfileChanged();
        this.updateCopy(key as string, value);
        this.bus.emit("setting.changed", key as string);
    }

    /**
     * The characters on this profile at their last login, this one among them, in order of their names; a character deleted
     * in the game is still listed, as the account cannot tell.
     */
    listProfileUsers(name: string): ProfileUser[] {
        return findProfileUsers(this.account.characters, name, this.player.key);
    }

    /** Which profile each character was on at its last login, by "Name - Realm". */
    listProfileAssignments(): { [character: string]: string } {
        return findProfileAssignments(this.account.characters);
    }

    /** The profile a new character starts on; undefined: one of its own, named after it. */
    getNewCharacterProfile(): string | undefined {
        return this.findNewCharacterProfile(this.account);
    }

    /** Which profile a new character starts on from now on; undefined: one of its own. */
    setNewCharacterProfile(name: string | undefined): void {
        this.account.newCharacterProfile = name;
    }

    /** Every profile of the account, by name. */
    listProfileNames(): string[] {
        const names: string[] = [];
        for (const [name] of pairs(this.account.profiles ?? {})) names.push(name as string);
        table.sort(names);
        return names;
    }

    /**
     * Deletes another character's profile (one deleted in the game, which the addon cannot tell). Not this character's own.
     * Its added spells stay. Should that character log in again, it gets its settings back from the copy in its own data.
     */
    deleteProfile(name: string): boolean {
        const profiles = this.account.profiles;
        if (profiles?.[name] === undefined || name === this.getProfileName()) return false;
        profiles[name] = undefined;
        setRevisionName(this.account, name, undefined);
        if (this.account.newCharacterProfile === name) this.account.newCharacterProfile = undefined;
        return true;
    }

    /**
     * This character goes on that profile, shared with whoever else is on it, from the next load of the interface on; false
     * for none, or the one it is on. Its own settings stay its own.
     */
    useProfile(name: string): boolean {
        const target = this.account.profiles?.[name];
        if (target === undefined || name === this.getProfileName()) return false;
        (this.character as CharacterTable).profileName = name;
        this.accountCharacter[PROFILE_KEY] = name;
        // The copy for older builds is left at the reload's logout and wins at the next load: it must be of the new profile,
        // not carry the old one's settings into it
        this.profile = target;
        return true;
    }

    /**
     * A new profile of this name, empty (the defaults) or a copy of this one, that this character goes on from the next load
     * of the interface on; false when the name is empty or taken.
     */
    createProfile(name: string, isCopy: boolean): boolean {
        const profiles = (this.account.profiles ??= {});
        if (name === "" || profiles[name] !== undefined) return false;
        profiles[name] = isCopy ? this.readProfileValues() : {};
        forgetRename(this.account.renamedProfiles, name);
        updateRevision(this.account, name);
        this.useProfile(name);
        // Until the reload the addon goes on reading the settings: an empty one takes the defaults at once
        this.fillProfileDefaults();
        return true;
    }

    /**
     * The profile this character is on takes a new name, for every character on it; false when the name is empty, the same,
     * or taken. Another character's own data names it the old way until its next login, which follows the rename.
     */
    changeProfileName(name: string): boolean {
        const profiles = (this.account.profiles ??= {});
        const old = this.getProfileName();
        if (name === "" || name === old || profiles[name] !== undefined) return false;
        profiles[name] = profiles[old];
        profiles[old] = undefined;
        setRevisionName(this.account, old, name);
        const renames = (this.account.renamedProfiles ??= {});
        renames[old] = name;
        renames[name] = undefined;
        if (this.account.newCharacterProfile === old) this.account.newCharacterProfile = name;
        (this.character as CharacterTable).profileName = name;
        for (const [, entry] of pairs(this.account.characters ?? {})) {
            const fields = entry as Record<string, unknown>;
            if (fields[PROFILE_KEY] === old) fields[PROFILE_KEY] = name;
        }
        return true;
    }

    /** The settings of that profile replace this one's, from the next load of the interface on. */
    copyProfile(from: string): boolean {
        const source = this.account.profiles?.[from];
        if (source === undefined || from === this.getProfileName()) return false;
        for (const [key] of pairs(this.profile)) this.profile[key as string] = undefined;
        for (const [key, value] of pairs(source)) this.profile[key as string] = copyValue(value);
        this.fillProfileDefaults();
        this.markProfileChanged();
        return true;
    }

    /** This character's profile's settings, as a copy, without any of a character's own: what an export carries. */
    readProfileValues(): Record<string, unknown> {
        const values: Record<string, unknown> = {};
        for (const [key, value] of pairs(this.profile)) if (!this.isOwnKey(key as string)) values[key as string] = copyValue(value);
        return values;
    }

    /** Settings from elsewhere (an import) replace this profile's, put right first, from the next load of the interface on. */
    replaceProfile(values: Record<string, unknown>): void {
        const clean = this.repairProfileValues(values);
        for (const [key] of pairs(this.profile)) this.profile[key as string] = undefined;
        for (const [key, value] of pairs(clean)) this.profile[key as string] = value;
        this.markProfileChanged();
    }

    /**
     * A new profile of settings from elsewhere, put right first, for any character to copy; false when the name is taken,
     * unless `canReplace` (that profile's settings then give way to these). `extras` are kept beside them as they are (what
     * the addon wants to hand the character that copies it).
     */
    saveProfile(name: string, values: Record<string, unknown>, extras: Record<string, unknown> = {}, canReplace = false): boolean {
        const profiles = (this.account.profiles ??= {});
        if (name === "" || (profiles[name] !== undefined && !canReplace)) return false;
        const stored = this.repairProfileValues(values);
        for (const [key, value] of pairs(extras)) stored[key as string] = copyValue(value);
        profiles[name] = stored;
        forgetRename(this.account.renamedProfiles, name);
        updateRevision(this.account, name);
        return true;
    }

    /** Settings from elsewhere as a profile would take them in (put right, see repairProfileValues), changing nothing. */
    readRepairedValues(values: Record<string, unknown>): Record<string, unknown> {
        return this.repairProfileValues(values);
    }

    /** A copy of the profile of this name, as it is kept; undefined for none. */
    readStoredProfile(name: string): Record<string, unknown> | undefined {
        const stored = this.account.profiles?.[name];
        return stored !== undefined ? (copyValue(stored) as Record<string, unknown>) : undefined;
    }

    /** This character's profile back to the defaults, from the next load of the interface on. */
    resetProfile(): void {
        for (const [key] of pairs(this.profile)) this.profile[key as string] = undefined;
        this.fillProfileDefaults();
        this.markProfileChanged();
    }

    /** A profile's settings it lacks take their defaults at once: until the reload the addon goes on reading them. */
    private fillProfileDefaults(): void {
        for (const [key, value] of pairs(this.createDefaults() as Record<string, unknown>)) {
            if (!this.isOwnKey(key as string) && this.profile[key as string] === undefined) this.profile[key as string] = value;
        }
    }

    /** The name of the profile this character uses. */
    getProfileName(): string {
        return (this.character as CharacterTable).profileName ?? "";
    }

    /** This character's key (its GUID), as listCharacters gives it. */
    getCharacterKey(): string {
        return this.player.key;
    }

    /**
     * The characters of the account whose settings the account keeps, this one among them, by name: "Castor Stormlight (Gnome Priest, Normal)".
     */
    listCharacters(): { key: string; label: string }[] {
        return listCharacterLabels(this.account.characters);
    }

    /** A setting a character keeps in the account's data (an accountCharacterKey), by its key; undefined for one not known. */
    getOfCharacter<K extends keyof T>(characterKey: string, key: K): T[K] | undefined {
        return this.account.characters?.[characterKey]?.[key as string] as T[K] | undefined;
    }

    /** Changes a setting of any character kept in the account's data; this character's is announced as a change. */
    changeOfCharacter<K extends keyof T>(characterKey: string, key: K, value: T[K]): void {
        const entry = this.account.characters?.[characterKey];
        if (entry === undefined) return;
        entry[key as string] = value;
        if (characterKey !== this.player.key) return;
        this.updateCopy(key as string, value);
        this.bus.emit("setting.changed", key as string);
    }

    private findTable(key: keyof T): Record<string, unknown> {
        if (this.accountCharacterKeys.has(key as string)) return this.accountCharacter;
        return this.characterKeys.has(key as string) ? this.character : this.profile;
    }

    /**
     * A profile's settings out of data from elsewhere: only the keys a profile has, each of its default's type, the rest
     * the defaults; then put right as saved settings are (the repair runs on them as one set, old keys too, which it may
     * move: an older build's string). An old key left after it is dropped.
     */
    private repairProfileValues(values: Record<string, unknown>): Record<string, unknown> {
        const all = this.createDefaults() as Record<string, unknown>;
        const oldKeys = new LuaSet<string>();
        for (const [key, value] of pairs(values)) {
            const byDefault = all[key];
            if (byDefault === undefined) oldKeys.add(key);
            if (byDefault === undefined || type(value) === type(byDefault)) all[key] = copyValue(value);
        }
        this.repair?.(all as T);
        const clean: Record<string, unknown> = {};
        for (const [key, value] of pairs(all)) if (!this.isOwnKey(key) && !oldKeys.has(key)) clean[key] = value;
        return clean;
    }

    /** Is the key a character's own, wherever it is kept? Who the character is (in the account's data) is no setting. */
    private isOwnKey(key: string): boolean {
        return (
            this.characterKeys.has(key) ||
            this.accountCharacterKeys.has(key) ||
            key === PROFILE_KEY ||
            key === ABOUT_KEY ||
            key === COPY_REVISION_KEY
        );
    }

    /** The character's own profile, "Castor Stormlight (Gnome Priest, Normal)", numbered where taken: empty, filled as it loads. */
    private findNewCharacterProfile(account: AccountTable): string | undefined {
        const name = account.newCharacterProfile;
        return name !== undefined && account.profiles?.[name] !== undefined ? name : undefined;
    }

    /** A new profile of the character's own; of a character with nothing saved, a fresh start (see isFreshStart). */
    private createOwnProfile(account: AccountTable, isNothingSaved = false): string {
        this.isFreshStart = isNothingSaved;
        const profiles = account.profiles!;
        const name = pickProfileName((taken) => profiles[taken] !== undefined, this.player);
        profiles[name] = {};
        return name;
    }

    /**
     * What the character holds that is no setting of its own goes into its profile: all it had, saved before profiles, or
     * the copy the last logout left for an older build (which may have changed it); dropped where it is out of date.
     */
    private takeIntoProfile(character: Record<string, unknown>, isTaken: boolean): void {
        let isFound = false;
        for (const [key, value] of pairs(character)) {
            if (this.isOwnKey(key as string)) continue;
            if (isTaken) this.profile[key as string] = value;
            character[key as string] = undefined;
            isFound = true;
        }
        // Another character's copy of it is out of date now: an older build may have changed this one
        if (isFound && isTaken) updateRevision(this.account, this.getProfileName());
    }

    /** This character's profile changed: a new number, which the copy left at the logout notes too. */
    private markProfileChanged(): void {
        const revision = updateRevision(this.account, this.getProfileName());
        if (this.hasLeftCopy) this.character[COPY_REVISION_KEY] = revision;
    }

    /**
     * The logout: a copy of the profile's settings, and of the character's own the account keeps, in the character's data,
     * where an older build reads them. It may come before the addon's other work at the logout (its onLogout hooks): what
     * they change goes into the copy as well (updateCopy).
     */
    @OnGameEvent("PLAYER_LOGOUT")
    writeCopyForOlderBuilds(): void {
        this.hasLeftCopy = true;
        this.character[COPY_REVISION_KEY] = readRevision(this.account, this.getProfileName());
        for (const [key, value] of pairs(this.profile)) if (!this.isOwnKey(key as string)) this.character[key as string] = copyValue(value);
        for (const key of this.accountCharacterKeys) this.character[key] = copyValue(this.accountCharacter[key]);
    }

    /** A setting changed once the copy for older builds was left: the copy has it too (a character's own is there already). */
    private updateCopy(key: string, value: unknown): void {
        if (this.hasLeftCopy && !this.characterKeys.has(key)) this.character[key] = copyValue(value);
    }

    /** What a character saved of its own that the account keeps now moves there (once: what the account has stays). */
    private saveInAccount(character: Record<string, unknown>): void {
        for (const key of this.accountCharacterKeys) {
            if (character[key] === undefined) continue;
            this.accountCharacter[key] ??= character[key];
            character[key] = undefined;
        }
    }

    /**
     * Every setting not saved yet takes its default; then the repair runs on the settings as one set (old keys too, which it
     * may move or drop), and each goes back into its table.
     */
    private fillAndRepair(): void {
        const values = this.createDefaults() as Record<string, unknown>;
        const keys = new LuaSet<string>();
        for (const [key] of pairs(values)) keys.add(key as string);
        for (const source of [this.profile, this.character, this.accountCharacter]) {
            for (const [key, value] of pairs(source)) {
                if (key === PROFILE_KEY || key === ABOUT_KEY) continue;
                values[key as string] = value;
                keys.add(key as string);
            }
        }
        this.repair?.(values as T);
        for (const [key] of pairs(values)) keys.add(key as string);
        for (const key of keys) this.findTable(key as keyof T)[key] = values[key];
    }
}

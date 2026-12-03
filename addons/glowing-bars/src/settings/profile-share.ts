// A profile as one string to share (issue #93): its settings and the spells the character added by ID, so a class's setup
// travels whole, to a friend, another account or a backup. "GB1:" and the data (see share-string.utils); a later format
// still reads this one. Taken in, it replaces this character's profile, or becomes a profile of its own any character can
// copy, its added spells with it. What is unknown or wrong in it falls back to the default, as in saved settings.
import { readShareString, buildShareString } from "@wowkit/wow";
import { ADDABLE_TYPES } from "./settings.constants";
import type { AddedSpell, AddonSettingsService } from "./settings.interface";

const PREFIX = "GB1:";
/** What the data says it is, and the version of its shape this build reads. */
const KIND = "GlowingBarsProfile";
const FORMAT = 1;
/** Longer than any profile: a paste of something else entirely is refused before it is read. */
const MAX_LENGTH = 500000;
/** How many bytes a profile's name has at most. */
const MAX_NAME_LENGTH = 48;
/** Where a profile made by an import keeps its added spells, for the character that copies it. */
const IMPORTED_SPELLS_KEY = "importedAddedSpells";

/** What a shared string holds. */
export interface SharedProfile {
    /** The name of the profile it was made of; what an import as a profile of its own is named after. */
    name: string;
    settings: Record<string, unknown>;
    addedSpells: AddedSpell[];
}

/** Why a string cannot be taken in: not one of ours or damaged, or made by a newer build. */
export type ImportProblem = "damaged" | "newer";

interface SharedData {
    kind?: unknown;
    format?: unknown;
    name?: unknown;
    settings?: unknown;
    addedSpells?: unknown;
}

/** A byte that continues a letter of several bytes (UTF-8): a name is not cut before one. */
function isLetterContinued(text: string, position: number): boolean {
    const byte = position <= text.length ? string.byte(text, position) : undefined;
    return byte !== undefined && byte >= 0x80 && byte < 0xc0;
}

/** A profile's name as typed or shared, made safe: no escape codes of the game's texts, no spaces around it, cut between letters. */
export function makeSafeProfileName(text: string): string {
    const [plain] = string.gsub(text, "[|%c]", "");
    const [trimmed] = string.gsub(plain, "^%s*(.-)%s*$", "%1");
    let end = math.min(trimmed.length, MAX_NAME_LENGTH);
    while (end > 0 && isLetterContinued(trimmed, end + 1)) end--;
    return trimmed.substring(0, end);
}

/** Are two values the same, tables by what they hold? */
function isSameData(a: unknown, b: unknown): boolean {
    if (type(a) !== "table" || type(b) !== "table") return a === b;
    const left = a as Record<string, unknown>;
    const right = b as Record<string, unknown>;
    for (const [key, value] of pairs(left)) if (!isSameData(value, right[key as string])) return false;
    for (const [key] of pairs(right)) if (left[key as string] === undefined) return false;
    return true;
}

export class ProfileShare {
    constructor(private readonly settings: AddonSettingsService) {}

    /**
     * A profile as a string to copy: this character's (the default) with its added spells, or another by name with the spells
     * an import left with it; undefined for no such profile, or when the client cannot make one.
     */
    buildExport(name = this.settings.getProfileName()): string | undefined {
        const isMine = name === this.settings.getProfileName();
        const settings = isMine ? this.settings.readProfileValues() : this.settings.readStoredProfile(name);
        if (settings === undefined) return undefined;
        // The spells an import left with this character's profile are its added spells by now, which the string carries
        const spells = isMine ? this.settings.get("addedSpells") : settings[IMPORTED_SPELLS_KEY];
        settings[IMPORTED_SPELLS_KEY] = undefined;
        const data = { kind: KIND, format: FORMAT, name, settings, addedSpells: this.listAddedSpells(spells) };
        return buildShareString(PREFIX, data);
    }

    /** The profile in a pasted string, or why it cannot be taken in. */
    readImport(text: string): SharedProfile | ImportProblem {
        const data = readShareString(PREFIX, text, MAX_LENGTH);
        if (type(data) !== "table") return "damaged";
        const { kind, format, name, settings, addedSpells } = data as SharedData;
        if (kind !== KIND || type(format) !== "number" || type(settings) !== "table") return "damaged";
        if ((format as number) > FORMAT) return "newer";
        return {
            name: this.makeSafeName(name),
            settings: settings as Record<string, unknown>,
            addedSpells: this.listAddedSpells(addedSpells),
        };
    }

    /** The profile replaces this character's (from the next load of the interface on); its added spells join this character's. */
    takeIntoMine(shared: SharedProfile): void {
        this.settings.replaceProfile(shared.settings);
        this.addSpells(shared.addedSpells);
    }

    /** The profile becomes one of its own, named after the one it was made of; its name. Its added spells wait for a copy. */
    saveAsNew(shared: SharedProfile): string {
        const base = string.format("%s (imported)", shared.name);
        let name = base;
        for (let number = 2; this.settings.readStoredProfile(name) !== undefined; number++) name = string.format("%s %d", base, number);
        this.settings.saveProfile(name, shared.settings, { [IMPORTED_SPELLS_KEY]: shared.addedSpells });
        return name;
    }

    /**
     * The profile under this name, replacing one of that name, and this character on it (from the next load of the interface
     * on), its added spells with it; false for an empty name.
     */
    saveAsNamed(shared: SharedProfile, name: string): boolean {
        if (name === this.settings.getProfileName()) {
            this.takeIntoMine(shared);
            return true;
        }
        if (!this.settings.saveProfile(name, shared.settings, { [IMPORTED_SPELLS_KEY]: shared.addedSpells }, true)) return false;
        return this.useImported(name);
    }

    /** What taking it in would change: how many of this profile's settings it sets otherwise, and how many spells it adds. */
    countChanges(shared: SharedProfile): { settings: number; spells: number } {
        const incoming = this.settings.readRepairedValues(shared.settings);
        const mine = this.settings.readProfileValues();
        let settings = 0;
        for (const [key, value] of pairs(incoming)) if (!isSameData(value, mine[key as string])) settings++;
        const added = this.settings.get("addedSpells");
        const isMine = (spell: AddedSpell) => added.some((each) => each.id === spell.id && each.reminderType === spell.reminderType);
        return { settings, spells: shared.addedSpells.filter((spell) => !isMine(spell)).length };
    }

    /** This character goes on a profile an import made (from the next load), and takes the spells it brought. */
    useImported(name: string): boolean {
        if (!this.settings.useProfile(name)) return false;
        this.takeImportedSpells(name);
        return true;
    }

    /** A profile was copied into this character's: the spells an import left with it join this character's added spells. */
    takeImportedSpells(profileName: string): void {
        this.addSpells(this.listAddedSpells(this.settings.readStoredProfile(profileName)?.[IMPORTED_SPELLS_KEY]));
    }

    /** The added spells of a list that make sense (a spell's number and a type a spell can be added as), as copies. */
    private listAddedSpells(list: unknown): AddedSpell[] {
        if (type(list) !== "table") return [];
        const spells: AddedSpell[] = [];
        for (const [, entry] of pairs(list as object)) {
            const spell = entry as Partial<AddedSpell> | undefined;
            const id = type(spell) === "table" ? tonumber(spell!.id) : undefined;
            if (id === undefined || !ADDABLE_TYPES.includes(spell!.reminderType!)) continue;
            spells.push({ id, reminderType: spell!.reminderType! });
        }
        return spells;
    }

    /** The spells join this character's added spells; one it has (the same spell, the same type) is not added twice. */
    private addSpells(spells: AddedSpell[]): void {
        if (spells.length === 0) return;
        const mine = [...this.settings.get("addedSpells")];
        for (const spell of spells) {
            if (!mine.some((each) => each.id === spell.id && each.reminderType === spell.reminderType)) mine.push(spell);
        }
        this.settings.change("addedSpells", mine);
    }

    /** A name the string gave, made safe (see makeSafeProfileName); "Profile" for none. */
    private makeSafeName(name: unknown): string {
        const clean = type(name) === "string" ? makeSafeProfileName(name as string) : "";
        return clean === "" ? "Profile" : clean;
    }
}

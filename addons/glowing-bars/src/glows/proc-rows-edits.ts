// The changes the rules window makes to the proc rows as saved: a rule set switched or logged, deleted (and put back), a
// built-in row back to the addon's, a row of the player's renamed (its look and switch with it) or deleted. A built-in row
// the player changed keeps its whole list of rule sets under its ID; one changed back to the addon's keeps none.
import type { SpellsService } from "@wowkit/wow";
import type { AddonSettingsService } from "../settings/settings.interface";
import type { StyleService } from "../settings/style.service";
import type { ProcRulesService } from "./proc-rules.service";
import { findBuiltInRow } from "./proc-rows-saved";
import { buildRowSwitchKey } from "./proc-look-row";
import {
    buildOwnRowId,
    copyRuleSets,
    isSameRuleSets,
    type ProcCondition,
    type ProcRow,
    type ProcRuleSet,
    type SavedProcRows,
} from "./proc-rows.interface";

/** What a rule set says of itself in the rules window's columns. */
export type RuleSetFlag = "isOff" | "isLogged";

/** A row of no name on a spell, not an item: the one a proc added by its ID was converted to. */
function isPlainSpellRow(row: ProcRow): boolean {
    return row.name === undefined && row.itemId === undefined;
}

export class ProcRowsEdits {
    constructor(
        private readonly settings: AddonSettingsService,
        private readonly procRules: ProcRulesService,
        private readonly styles: StyleService,
        private readonly spells: SpellsService,
    ) {}

    /** The row as saved: the player's, or a built-in one with what they changed of it. */
    findRow(rowId: string): ProcRow | undefined {
        const saved = this.procRules.readSavedRows();
        const own = saved.own.find((row) => row.id === rowId);
        if (own !== undefined) return own;
        const builtIn = findBuiltInRow(rowId);
        return builtIn !== undefined ? { ...builtIn, ruleSets: saved.changed[rowId] ?? builtIn.ruleSets } : undefined;
    }

    /** Is it a row of the player's own (renamed and deleted as theirs; a built-in one goes back to Defaults instead)? */
    isOwnRow(rowId: string): boolean {
        return this.procRules.readSavedRows().own.some((row) => row.id === rowId);
    }

    /** Is it a built-in row whose rule sets differ from the addon's? */
    isChanged(rowId: string): boolean {
        return this.procRules.readSavedRows().changed[rowId] !== undefined;
    }

    setFlag(rowId: string, index: number, flag: RuleSetFlag, isOn: boolean): void {
        this.changeRuleSets(rowId, (ruleSets) => {
            if (ruleSets[index] !== undefined) ruleSets[index]![flag] = isOn ? true : undefined;
        });
    }

    /** Deletes the rule set; returns it, to put back with insertRuleSet. */
    deleteRuleSet(rowId: string, index: number): ProcRuleSet | undefined {
        let deleted: ProcRuleSet | undefined;
        this.changeRuleSets(rowId, (ruleSets) => {
            deleted = ruleSets.splice(index, 1)[0];
        });
        return deleted;
    }

    insertRuleSet(rowId: string, index: number, ruleSet: ProcRuleSet): void {
        this.changeRuleSets(rowId, (ruleSets) => {
            ruleSets.splice(math.min(index, ruleSets.length), 0, ruleSet);
        });
    }

    /** The rule set at this place takes these conditions (its Enabled and Log stay); none: a new one, at the end. */
    saveRuleSet(rowId: string, index: number | undefined, conditions: ProcCondition[]): void {
        const copied = conditions.map((condition) => ({ ...condition }));
        this.changeRuleSets(rowId, (ruleSets) => {
            const ruleSet = index !== undefined ? ruleSets[index] : undefined;
            if (ruleSet !== undefined) ruleSet.conditions = copied;
            else ruleSets.push({ conditions: copied });
        });
    }

    /**
     * A new row of the player's for the spell (or the item: its key, and the item), of no rule set yet; its ID, or none when
     * the spell has a row of that name.
     */
    addOwnRow(spellId: number, name: string | undefined, itemId?: number): string | undefined {
        const saved = this.copySaved();
        const isTaken = saved.own.some((row) => row.spellId === spellId && row.name === name);
        if (isTaken || this.procRules.findRow(spellId, name) !== undefined) return undefined;
        let next = 1;
        while (saved.own.some((row) => row.id === buildOwnRowId(next))) next++;
        const id = buildOwnRowId(next);
        saved.own.push({ id, spellId, itemId, name, ruleSets: [] });
        this.settings.change("procRows", saved);
        return id;
    }

    /** The one-time note on the converted rules was read. */
    markNoteDone(): void {
        this.settings.change("procRows", { ...this.copySaved(), isNoteDone: true });
    }

    /** The spell was looked at: its rows are no longer marked "Check this spell". */
    clearCheckSpell(spellId: number): void {
        const saved = this.copySaved();
        const key = this.styles.getSpellKey(spellId);
        const kept = saved.checkSpells?.filter((marked) => this.styles.getSpellKey(marked) !== key);
        if (kept === undefined || kept.length === saved.checkSpells?.length) return;
        // Set, not spread: an undefined in a spread is no key in Lua, and would leave the old list
        saved.checkSpells = kept.length > 0 ? kept : undefined;
        this.settings.change("procRows", saved);
    }

    /** The offered new rows are done with: taken (their switches on) or, with none given, left off. */
    resolveOffers(rowIds: string[], switchesOn: string[]): void {
        const saved = this.copySaved();
        saved.newRows = { ...(saved.newRows ?? {}) };
        for (const rowId of rowIds) saved.newRows[rowId] = "done";
        const switches = { ...this.settings.get("enabledSpells") };
        for (const switchKey of switchesOn) switches[switchKey] = undefined;
        this.settings.change("enabledSpells", switches);
        this.settings.change("procRows", saved);
    }

    /** The player's own rows as saved. */
    listOwnRows(): ProcRow[] {
        return this.procRules.readSavedRows().own;
    }

    /** A built-in row follows the addon's rule sets again. */
    restoreDefaults(rowId: string): void {
        const saved = this.copySaved();
        saved.changed[rowId] = undefined;
        this.settings.change("procRows", saved);
    }

    /** A row of the player's takes this name (empty: none); false when another row of the spell has it. */
    changeRowName(rowId: string, name: string | undefined): boolean {
        const saved = this.copySaved();
        const row = saved.own.find((each) => each.id === rowId);
        if (row === undefined || row.name === name) return row !== undefined;
        const isTaken = saved.own.some((other) => other.spellId === row.spellId && other.name === name);
        if (isTaken || this.procRules.findRow(row.spellId, name) !== undefined) return false;
        this.changeLookName(row.spellId, row.name, name);
        row.name = name;
        this.settings.change("procRows", saved);
        return true;
    }

    deleteRow(rowId: string): void {
        const saved = this.copySaved();
        saved.own = saved.own.filter((row) => row.id !== rowId);
        this.settings.change("procRows", saved);
    }

    /**
     * A proc the player added by its ID goes (any rank), and the row of theirs of no name on its spell with it: the
     * conversion made that row of it, and one without the other would still glow. Its row on the Procs tab is the added one.
     */
    removeAddedProc(spellId: number): void {
        const key = this.styles.getSpellKey(spellId);
        // Not converted yet: the rows are made of the added spells each time
        if (this.settings.get("procRows").isConverted) {
            const saved = this.copySaved();
            const kept = saved.own.filter((row) => !isPlainSpellRow(row) || this.styles.getSpellKey(row.spellId) !== key);
            if (kept.length < saved.own.length) this.settings.change("procRows", { ...saved, own: kept });
        }
        const added = this.settings.get("addedSpells");
        this.settings.change(
            "addedSpells",
            added.filter((spell) => spell.reminderType !== "proc" || this.styles.getSpellKey(spell.id) !== key),
        );
    }

    /** Changes the row's rule sets: a built-in row's are kept only while they differ from the addon's. */
    private changeRuleSets(rowId: string, change: (this: void, ruleSets: ProcRuleSet[]) => void): void {
        const saved = this.copySaved();
        const own = saved.own.find((row) => row.id === rowId);
        if (own !== undefined) {
            change(own.ruleSets);
            this.settings.change("procRows", saved);
            return;
        }
        const builtIn = findBuiltInRow(rowId);
        if (builtIn === undefined) return;
        const ruleSets = copyRuleSets(saved.changed[rowId] ?? builtIn.ruleSets);
        change(ruleSets);
        saved.changed[rowId] = isSameRuleSets(ruleSets, builtIn.ruleSets) ? undefined : ruleSets;
        this.settings.change("procRows", saved);
    }

    /** The rows as saved, a copy to change (made from the old rules first if they were not yet). */
    private copySaved(): SavedProcRows {
        const saved = this.procRules.readSavedRows();
        const changed: SavedProcRows["changed"] = {};
        for (const [rowId, ruleSets] of pairs(saved.changed)) changed[rowId as string] = copyRuleSets(ruleSets ?? []);
        const own = saved.own.map((row) => ({ ...row, ruleSets: copyRuleSets(row.ruleSets) }));
        const newRows = saved.newRows !== undefined ? { ...saved.newRows } : undefined;
        const checkSpells = saved.checkSpells !== undefined ? [...saved.checkSpells] : undefined;
        return { ...saved, own, changed, deleted: { ...saved.deleted }, isConverted: true, newRows, checkSpells };
    }

    /** The look and switch of the spell's row of the old name go to the row of the new one (none: the spell's own row). */
    private changeLookName(spellId: number, oldName: string | undefined, newName: string | undefined): void {
        const spellKey = this.styles.getSpellKey(spellId);
        const buildLookKey = (name: string | undefined) => (name !== undefined ? `proc:${spellKey} (${name})` : `proc:${spellKey}`);
        const buildSwitchKey = (name: string | undefined) =>
            name !== undefined ? buildRowSwitchKey(this.spells, spellId, name) : string.format("%d", spellId);
        const looks = { ...this.settings.get("spellStyles") };
        looks[buildLookKey(newName)] = looks[buildLookKey(oldName)];
        looks[buildLookKey(oldName)] = undefined;
        const switches = { ...this.settings.get("enabledSpells") };
        // The spell's own switch is its switch on the other tabs too (its cooldown's): copied to a name, never cleared or overwritten
        if (newName !== undefined) switches[buildSwitchKey(newName)] = switches[buildSwitchKey(oldName)];
        if (oldName !== undefined) switches[buildSwitchKey(oldName)] = undefined;
        this.settings.change("spellStyles", looks);
        this.settings.change("enabledSpells", switches);
    }
}

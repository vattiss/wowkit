// The engine of the proc rules (beta, "Use advanced proc rules"): the addon's built-in proc rows of the class and the
// player's own (see proc-rows-engine.ts), made once from the old rules (see proc-rows-saved.ts): a spell glows while a rule set of one of its rows holds (see proc-rows-evaluate.ts), in the look
// of each such row (each condition asked as proc-condition-checks.ts says). The rule sets with conditions only the game
// knows in a fight (health, stacks) are left to HiddenRulesService.
import { OnEvent } from "@wowkit/core";
import {
    type AurasService,
    type CooldownViewerService,
    type PlayerService,
    type SpellDetailsService,
    type SpellsService,
    type UnitsService,
    buildNameKey,
} from "@wowkit/wow";
import type { AddonSettingsService } from "../settings/settings.interface";
import { ProcConditionChecks } from "./proc-condition-checks";
import type { ConvertContext } from "./proc-rows-convert";
import type { ProcRow, SavedProcRows } from "./proc-rows.interface";
import { decideNewRows } from "./proc-rows-offers";
import { buildRowSwitchKey } from "./proc-look-row";
import { convertOldRules, hasOldRules, type OldRuleSettings } from "./proc-rows-saved";
import { listClassRows } from "./proc-rows.constants";
import { listEngineRows, type EngineCondition, type EngineRow } from "./proc-rows-engine";
import { hasGates, isRuleSetLit } from "./proc-rows-evaluate";
import type { StanceProcsService } from "./stance-procs.service";
import type { CooldownTrackerService } from "./cooldown-tracker.service";
import type { BuffStateService } from "../character/buff-state.service";

export class ProcRulesService {
    /** The rows of each spell by its name: worked out again when a setting or the spells change. */
    private rowsByName: LuaMap<string, EngineRow[]> | undefined;
    private spellIds: number[] | undefined;
    /** The spells (by their keys) with a row of no name, whose own row on the Procs tab shows; worked out with the rows. */
    private plainKeys = new LuaSet<string>();
    /** Every row in the engine's order, those of a spell whose rule sets are all off too: the rows of the Procs tab. */
    private tableRows: EngineRow[] = [];
    /** The rows of the Procs tab by their spells' keys. */
    private tableRowsByName = new LuaMap<string, EngineRow[]>();
    /** The spell each look row lit at the last look glows on (see markLookSpell): a group's row is no spell of its own. */
    private readonly lookSpells = new LuaMap<number, number>();
    /**
     * The rows a rule set the addon can read lit at the last look, with the place of that rule set (each row glows in its
     * own look): a rule set of the same row only the game can light then has nothing to add.
     */
    private readonly litRows = new LuaMap<string, number>();
    /** The rows a rule set only the game can light in a fight may glow by now (the place of that rule set), see HiddenRulesService. */
    private readonly hiddenLit = new LuaMap<string, number>();
    /** The rows whose glow went up at the last look (lit, ready, switched on). */
    private readonly shownRows = new LuaSet<string>();
    /** The rows with a rule set only the game can light in a fight, worked out with the others. */
    private hiddenRows: EngineRow[] = [];
    private readonly checks: ProcConditionChecks;
    /** Has the spellbook been indexed since the login: are the spells' names known? */
    private isBookIndexed = false;
    /** Were the new built-in rows looked at since the login? Only the first look is a new player's (see applyNewRows). */
    private hasLookedAtNewRows = false;

    constructor(
        private readonly settings: AddonSettingsService,
        private readonly spells: SpellsService,
        private readonly player: PlayerService,
        private readonly units: UnitsService,
        private readonly spellDetails: SpellDetailsService,
        private readonly stanceProcs: StanceProcsService,
        private readonly cooldownViewer: CooldownViewerService,
        private readonly auras: AurasService,
        private readonly buffState: BuffStateService,
        tracker: CooldownTrackerService,
    ) {
        const game = { spells, player, units, spellDetails, stanceProcs, cooldownViewer, auras, buffState, tracker };
        this.checks = new ProcConditionChecks(game);
    }

    /** Does the new engine decide the procs (the player switched it on)? */
    isOn(): boolean {
        return this.settings.get("shouldUseProcRules");
    }

    @OnEvent("setting.changed", "spells.refreshed", "spells.invalidated", "spellbook.indexed")
    forgetRules(): void {
        this.rowsByName = undefined;
        this.spellIds = undefined;
    }

    /**
     * Saves the rows made from the old rules, once, whether the rules are on or not: when the spellbook is first indexed (the
     * spells' names are known, which tell a spell's ranks for one), and when settings without rows come in later (an
     * imported or copied profile). Until then the rows are made from the old rules each time. The new built-in rows are
     * looked at then too (see decideNewRows).
     */
    @OnEvent("spellbook.indexed", "setting.changed")
    saveRowsOnce(key?: string): void {
        if (key === undefined) this.isBookIndexed = true;
        if (!this.isBookIndexed || this.player.getClassToken() === undefined) return;
        if (!this.settings.get("procRows").isConverted)
            this.settings.change("procRows", convertOldRules(this.readOldRules(), this.createContext()));
        this.applyNewRows();
    }

    /** The new built-in rows not looked at yet: on for a new player, else switched off and offered (see decideNewRows). */
    private applyNewRows(): void {
        // Rows looked at later, the same session, came with a config taken in: a profile copied or used, an import
        const isNewPlayer = this.settings.isFreshStart && !this.hasLookedAtNewRows;
        this.hasLookedAtNewRows = true;
        const classRows = listClassRows(this.player.getClassToken());
        const offered = decideNewRows(this.settings.get("procRows"), classRows, isNewPlayer, (row) => this.findRowSwitchKey(row));
        if (offered === undefined) return;
        // The rows first: each change comes back here (setting.changed), and the rows say the new ones were looked at
        this.settings.change("procRows", offered.saved);
        const switches = { ...this.settings.get("enabledSpells") };
        for (const switchKey of offered.switchesOff) switches[switchKey] = false;
        this.settings.change("enabledSpells", switches);
    }

    /** The switch of the row on the Procs tab: its spell's for a row of no name, else its group's ("group:Revenge:dodge"). */
    findRowSwitchKey(row: ProcRow): string {
        return row.name === undefined ? string.format("%d", row.spellId) : this.findSwitchKey(row);
    }

    /** Was the spell marked when its rules were converted: may its rows glow otherwise than the old rules did? */
    isCheckSpell(spellId: number): boolean {
        const key = this.findSpellKey(spellId);
        return this.readSavedRows().checkSpells?.some((marked) => this.findSpellKey(marked) === key) === true;
    }

    /** The spells the rows can light by the ticks' engine: those with a rule set switched on whose answer the addon can know. */
    listSpellIds(): number[] {
        if (this.spellIds !== undefined) return this.spellIds;
        const ids: number[] = [];
        for (const row of this.listRows()) {
            const isReadable = row.ruleSets.some((ruleSet) => ruleSet.isOff !== true && !hasGates(ruleSet));
            if (isReadable && !ids.includes(row.spellId)) ids.push(row.spellId);
        }
        if (this.player.getClassToken() !== undefined) this.spellIds = ids;
        return ids;
    }

    /** Has the player old rules to make the rows from again (Restore my old rules)? */
    hasOldRules(): boolean {
        return hasOldRules(this.readOldRules());
    }

    /** Makes the rows from the old rules again, as when they were made the first time: what was changed since is gone. */
    restoreOldRules(): void {
        const { newRows, isNoteDone } = this.settings.get("procRows");
        this.settings.change("procRows", { ...convertOldRules(this.readOldRules(), this.createContext()), newRows, isNoteDone });
    }

    /**
     * Has the spell a row of no name? Only then its own row on the Procs tab shows, with its look and switch; its named rows
     * do the rest.
     */
    hasPlainRow(spellId: number): boolean {
        this.ensureRows();
        return this.plainKeys.has(this.findSpellKey(spellId));
    }

    /** The rows of the Procs tab while the rules are on: every row, one whose rule sets are all off too (to switch back on). */
    listRows(): EngineRow[] {
        this.ensureRows();
        return this.tableRows;
    }

    /** The spells with a row of no name: their own rows on the Procs tab, one whose rule sets are all off too. */
    listPlainSpellIds(): number[] {
        const ids: number[] = [];
        for (const row of this.listRows()) if (row.name === undefined && !ids.includes(row.spellId)) ids.push(row.spellId);
        return ids;
    }

    /** The spell's row of this name (none: its row of no name). */
    findRow(spellId: number, name: string | undefined): EngineRow | undefined {
        this.ensureRows();
        return this.tableRowsByName.get(this.findSpellKey(spellId))?.find((row) => row.name === name);
    }

    /** The row of this ID on the Procs tab. */
    findRowById(rowId: string): EngineRow | undefined {
        return this.listRows().find((row) => row.id === rowId);
    }

    /**
     * Are named rows all the rows the spell has (one only the game lights in a fight too)? Its own row is then hidden, and
     * its plain switch (a cooldown's, an item's Low stock) is not theirs.
     */
    hasOnlyGroupRows(spellId: number): boolean {
        this.ensureRows();
        const rows = this.tableRowsByName.get(this.findSpellKey(spellId));
        return rows !== undefined && rows.length > 0 && !this.hasPlainRow(spellId);
    }

    /** Does the spell's own row show on the Procs tab: always without the rules, with them while it has a rule of no group (or no rule)? */
    hasOwnRow(spellId: number): boolean {
        return !this.isOn() || !this.hasOnlyGroupRows(spellId);
    }
    /** A new look at the procs: what was lit at the last one is forgotten, a spell not looked at again is lit by nothing. */
    forgetLit(): void {
        for (const [lookRow] of this.lookSpells) this.lookSpells.delete(lookRow);
        for (const [rowId] of this.litRows) this.litRows.delete(rowId);
        for (const rowId of this.shownRows) this.shownRows.delete(rowId);
    }

    /**
     * The spell's rows lit by their rules now, each marked lit; undefined for a spell with no rule (a proc added before the
     * rules), which goes by the game calling it usable (isUsable).
     */
    listLitRows(spellId: number): EngineRow[] | undefined {
        const rows = this.findRowsOf(spellId);
        return rows !== undefined ? this.findLitRows(spellId, rows) : undefined;
    }

    /** Does the game call the spell usable now? */
    isUsable(spellId: number): boolean {
        return this.checks.isUsable(spellId);
    }

    /** A lit row's look row glows on this spell (its rank on the bars) until the next look: the row's glow is up. */
    markLookSpell(lookRow: number, spellId: number, rowId: string): void {
        this.lookSpells.set(lookRow, spellId);
        this.shownRows.add(rowId);
    }

    /** The spell a look row lit at the last look glows on; undefined for one not lit. */
    findLookSpell(lookRow: number): number | undefined {
        return this.lookSpells.get(lookRow);
    }

    /** The rows a rule set of which holds now, each marked lit; none: the spell stays dark. A row switched off lights nothing. */
    private findLitRows(spellId: number, rows: EngineRow[]): EngineRow[] {
        const enabledSpells = this.settings.get("enabledSpells");
        const check = (condition: EngineCondition) => this.checks.judgeCondition(spellId, condition);
        const lit: EngineRow[] = [];
        for (const row of rows) {
            this.litRows.delete(row.id);
            if (row.name !== undefined && enabledSpells[this.findSwitchKey(row)] === false) continue;
            const index = row.ruleSets.findIndex((ruleSet) => isRuleSetLit(ruleSet, check));
            if (index < 0) continue;
            this.litRows.set(row.id, index);
            lit.push(row);
        }
        return lit;
    }

    /** The switch of a named row on the Procs tab (see buildRowSwitchKey). */
    private findSwitchKey(row: ProcRow): string {
        return buildRowSwitchKey(this.spells, row.spellId, row.name ?? "");
    }

    /**
     * The buffs the rule sets switched on ask for (the player's on a buff, any on its stacks), for the Cooldown Manager to
     * track; none while the rules are off.
     */
    listRuleBuffs(): number[] {
        if (!this.isOn()) return [];
        const buffs: number[] = [];
        for (const row of this.listRows()) {
            for (const ruleSet of row.ruleSets.filter((each) => each.isOff !== true)) {
                for (const { type: asked, value, isOwn } of ruleSet.conditions) {
                    const isAsked = asked === "buffStacks" || (asked === "buff" && isOwn === true);
                    if (isAsked && value !== undefined && !buffs.includes(value)) buffs.push(value);
                }
            }
        }
        return buffs;
    }

    /** Did a rule set the addon can read light the row at the last look? */
    isRowLitNow(rowId: string): boolean {
        return this.litRows.has(rowId);
    }

    /**
     * The rule set that lights the row now: one the addon read (its glow up: not while the spell is on its cooldown, or the
     * row switched off), else one the game may light in a fight (its glow up).
     */
    findLitRuleSet(rowId: string): { index: number; isHidden: boolean } | undefined {
        const read = this.litRows.get(rowId);
        if (read !== undefined && this.shownRows.has(rowId)) return { index: read, isHidden: false };
        const hidden = this.hiddenLit.get(rowId);
        return hidden !== undefined ? { index: hidden, isHidden: true } : undefined;
    }

    /** The glows of the rule sets only the game can light are looked at again: none is up until marked. */
    forgetHiddenLit(): void {
        for (const [rowId] of this.hiddenLit) this.hiddenLit.delete(rowId);
    }

    /** The glow of this rule set, one only the game can light in a fight, is up (the first of the row's counts). */
    markHiddenLit(rowId: string, index: number): void {
        if (!this.hiddenLit.has(rowId)) this.hiddenLit.set(rowId, index);
    }

    /** The spell's rows on the Procs tab (any rank). */
    listRowsOf(spellId: number): EngineRow[] {
        this.ensureRows();
        return this.tableRowsByName.get(this.findSpellKey(spellId)) ?? [];
    }

    /** The rows with a rule set only the game can light in a fight: lit by a service of their own (see HiddenRulesService). */
    listHiddenRows(): EngineRow[] {
        this.ensureRows();
        return this.hiddenRows;
    }

    /** What a readable condition says of the spell now (see ProcConditionChecks). */
    judgeCondition(spellId: number, condition: EngineCondition): boolean | undefined {
        return this.checks.judgeCondition(spellId, condition);
    }

    /**
     * The rows of the spell (any rank, by its name's key, however the client writes it); undefined for a spell with no rule,
     * none for one with No glow rules only.
     */
    private findRowsOf(spellId: number): EngineRow[] | undefined {
        return this.ensureRows().get(this.findSpellKey(spellId));
    }

    private ensureRows(): LuaMap<string, EngineRow[]> {
        this.rowsByName ??= this.buildRows();
        return this.rowsByName;
    }

    /** The rows of every spell by its key, and beside them the rows in order, the hidden ones and the spells of plain rows. */
    private buildRows(): LuaMap<string, EngineRow[]> {
        const engineRows = listEngineRows(listClassRows(this.player.getClassToken()), this.readSavedRows());
        const byName = new LuaMap<string, EngineRow[]>();
        // Only the spells with a rule set switched on, or added with a row, have rows: one whose rule sets are all off goes by
        // the game; a proc added with no row (after the rules were converted) glows while the game calls it usable, as before
        const rowKeys = new LuaSet<string>();
        for (const row of engineRows) {
            rowKeys.add(this.findSpellKey(row.spellId));
            if (row.ruleSets.some((ruleSet) => ruleSet.isOff !== true)) byName.set(this.findSpellKey(row.spellId), []);
        }
        for (const spellId of this.listAddedProcs()) {
            const key = this.findSpellKey(spellId);
            if (rowKeys.has(key)) byName.set(key, byName.get(key) ?? []);
        }
        this.hiddenRows = [];
        this.tableRows = engineRows;
        this.tableRowsByName = new LuaMap<string, EngineRow[]>();
        this.plainKeys = new LuaSet<string>();
        for (const row of engineRows) {
            const key = this.findSpellKey(row.spellId);
            const tableRows = this.tableRowsByName.get(key) ?? [];
            tableRows.push(row);
            this.tableRowsByName.set(key, tableRows);
            const rows = byName.get(key);
            if (rows === undefined) continue;
            rows.push(row);
            if (row.name === undefined) this.plainKeys.add(key);
            if (row.ruleSets.some((ruleSet) => hasGates(ruleSet))) this.hiddenRows.push(row);
        }
        return byName;
    }

    /** The procs the player added by their IDs on the Procs tab. */
    private listAddedProcs(): number[] {
        return this.settings
            .get("addedSpells")
            .filter((spell) => spell.reminderType === "proc")
            .map((spell) => spell.id);
    }

    /** The rows as the player keeps them; until they are saved (see saveRowsOnce), made from the old rules. */
    readSavedRows(): SavedProcRows {
        const saved = this.settings.get("procRows");
        return saved.isConverted ? saved : convertOldRules(this.readOldRules(), this.createContext());
    }

    private readOldRules(): OldRuleSettings {
        const procRules = this.settings.get("procRules");
        return { procRules, disabledProcRules: this.settings.get("disabledProcRules"), addedProcs: this.listAddedProcs() };
    }

    private createContext(): ConvertContext {
        return {
            findSpellKey: (id: number) => this.findSpellKey(id),
            isGroupOff: (id: number, group: string) => this.isGroupOff(id, group),
            isSpellOff: (id: number) => this.settings.get("enabledSpells")[string.format("%d", id)] === false,
        };
    }

    private findSpellKey(spellId: number): string {
        return buildNameKey(this.spells.getSpellLabel(spellId) ?? string.format("%d", spellId));
    }

    /** Is the row of the spell's group switched off on the Procs tab? */
    private isGroupOff(spellId: number, group: string): boolean {
        return this.settings.get("enabledSpells")[buildRowSwitchKey(this.spells, spellId, group)] === false;
    }
}

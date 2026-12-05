// The engine of the proc rules (beta, "Use advanced proc rules"): the addon's built-in proc rows of the class and the
// player's own (see proc-rows-engine.ts), for now converted from the old rules each time they change (see
// proc-rows-convert.ts): a spell glows while a rule set of one of its rows holds (see proc-rows-evaluate.ts), with the look
// of the first such row. The conditions only the game knows (health,
// stacks) are left to their own services.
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
import { BUILT_IN_PROC_RULES, GROUP_ROLE_TOKENS } from "./proc-rules.constants";
import {
    buildGroupSwitchKey,
    buildProcRuleKey,
    PERCENT_TYPES,
    HIDDEN_TYPES,
    type BuiltInProcRule,
    type ProcConditionType,
    type ProcRule,
} from "./proc-rules.interface";
import { convertOldSettings } from "./proc-rows-convert";
import { BUILT_IN_PROC_ROWS } from "./proc-rows.constants";
import { listEngineRows, type EngineCondition, type EngineRow } from "./proc-rows-engine";
import { isRuleSetLit } from "./proc-rows-evaluate";
import type { StanceProcsService } from "./stance-procs.service";
import type { BuffStateService } from "../character/buff-state.service";

/** What a condition says of a spell now: holds, does not, or the game does not tell (undefined). */
type Check = (this: void, spellId: number, condition: EngineCondition) => boolean | undefined;

export class ProcRulesService {
    /** The rows of each spell by its name: worked out again when a setting or the spells change. */
    private rowsByName: LuaMap<string, EngineRow[]> | undefined;
    private spellIds: number[] | undefined;
    /** The spells with a rule of no group, whose own row on the Procs tab shows; worked out again with the rules. */
    private plainRowIds: LuaSet<number> | undefined;
    /** The group of the rule that lit each spell at the last look; none: the spell's own row. */
    private readonly litGroups = new LuaMap<number, string>();
    /** The spells a rule whose answer the addon knows lit at the last look: a rule on the health then has nothing to add. */
    private readonly litSpells = new LuaSet<number>();
    /** The player's rules on the health that are on, worked out with the others. */
    private ownHealthRules: ProcRule[] | undefined;
    /** The rules on a buff's stacks that count, the addon's and the player's, worked out with the others. */
    private stackRules: BuiltInProcRule[] | undefined;
    private readonly checks: { [conditionType in ProcConditionType]?: Check };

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
    ) {
        this.checks = {
            usable: (spellId) => this.isUsable(spellId),
            buff: (_spellId, condition) => this.isBuffUp(condition.value ?? 0, condition.isOwn === true),
            targetType: (spellId, condition) => this.isTargetOfType(spellId, condition),
            afterBlock: () => this.stanceProcs.isAfterAvoided("BLOCK"),
            afterDodge: () => this.stanceProcs.isAfterAvoided("DODGE"),
            afterParry: () => this.stanceProcs.isAfterAvoided("PARRY"),
            targetDodged: () => this.stanceProcs.hasTargetDodged(),
            free: (spellId) => this.spellDetails.isFreeNow(spellId),
            instant: (spellId) => this.spellDetails.isInstantNow(spellId),
            // Only a yes counts: the game gives no answer without a target, or for a spell it cannot range
            inRange: (spellId) => this.spellDetails.isInRange(spellId, "target") === true,
            myRole: (_spellId, condition) => this.isMyRole(condition.value ?? 0),
            myTree: (_spellId, condition) => condition.value !== undefined && this.player.findMainTalentTree() === condition.value,
        };
    }

    /** Does the new engine decide the procs (the player switched it on)? */
    isOn(): boolean {
        return this.settings.get("shouldUseProcRules");
    }

    @OnEvent("setting.changed", "spells.refreshed", "spells.invalidated", "spellbook.indexed")
    forgetRules(): void {
        this.rowsByName = undefined;
        this.spellIds = undefined;
        this.plainRowIds = undefined;
        this.ownHealthRules = undefined;
        this.stackRules = undefined;
    }

    /** Every rule that counts: the class's own but those switched off, and the player's. */
    listRules(): BuiltInProcRule[] {
        const disabled = this.settings.get("disabledProcRules");
        const builtIn = BUILT_IN_PROC_RULES[this.player.getClassToken() ?? ""] ?? [];
        const own = this.settings
            .get("procRules")
            .filter((rule) => rule.isOff !== true)
            .map((rule) => ({ ...rule, isOwn: true }));
        return [...builtIn.filter((rule) => disabled[buildProcRuleKey(rule)] !== true), ...own];
    }

    /** The spells the rules can light by the ticks' engine: those with a rule whose answer the addon can know. */
    listSpellIds(): number[] {
        if (this.spellIds !== undefined) return this.spellIds;
        const ids: number[] = [];
        for (const rule of this.listRules()) if (!HIDDEN_TYPES.includes(rule.kind) && !ids.includes(rule.spellId)) ids.push(rule.spellId);
        if (this.player.getClassToken() !== undefined) this.spellIds = ids;
        return ids;
    }

    /**
     * Has the spell a rule of no group (not one on the health, which has a row of its own)? Only then its own row on the Procs
     * tab shows, with its look and switch; the rows of its groups do the rest.
     */
    hasPlainRow(spellId: number): boolean {
        if (this.plainRowIds === undefined) {
            const ids = new LuaSet<number>();
            for (const rule of this.listRules()) if (rule.group === undefined && !HIDDEN_TYPES.includes(rule.kind)) ids.add(rule.spellId);
            if (this.player.getClassToken() !== undefined) this.plainRowIds = ids;
            return ids.has(spellId);
        }
        return this.plainRowIds.has(spellId);
    }

    /** Are the rows of its groups all the spell's rules have (it has rules, each of a group)? Its own row is then hidden. */
    hasOnlyGroupRows(spellId: number): boolean {
        return this.listSpellIds().includes(spellId) && !this.hasPlainRow(spellId);
    }

    /** Does the spell's own row show on the Procs tab: always without the rules, with them while it has a rule of no group (or no rule)? */
    hasOwnRow(spellId: number): boolean {
        return !this.isOn() || !this.hasOnlyGroupRows(spellId);
    }
    /** A new look at the procs: what was lit at the last one is forgotten, a spell not looked at again is lit by nothing. */
    forgetLit(): void {
        for (const [spellId] of this.litGroups) this.litGroups.delete(spellId);
        for (const spellId of this.litSpells) this.litSpells.delete(spellId);
    }

    /** Is the proc up by its rules? A spell with no rule (a proc added before the rules) goes by the game calling it usable. */
    isProcUp(spellId: number): boolean {
        this.litGroups.delete(spellId);
        this.litSpells.delete(spellId);
        const rows = this.findRowsOf(spellId);
        if (rows === undefined) return this.isUsable(spellId);
        const lit = this.findLitRow(spellId, rows);
        if (lit !== undefined) this.litSpells.add(spellId);
        if (lit?.name !== undefined && lit.name !== "") this.litGroups.set(spellId, lit.name);
        return lit !== undefined;
    }

    /** The first row a rule set of which holds now; none: the spell stays dark. A row switched off on the Procs tab lights nothing. */
    private findLitRow(spellId: number, rows: EngineRow[]): EngineRow | undefined {
        const enabledSpells = this.settings.get("enabledSpells");
        const check = (condition: EngineCondition) => this.checks[condition.type]?.(spellId, condition);
        for (const row of rows) {
            if (row.name !== undefined && enabledSpells[this.findSwitchKey(row)] === false) continue;
            if (row.ruleSets.some((ruleSet) => isRuleSetLit(ruleSet, check))) return row;
        }
        return undefined;
    }

    /** The switch of a named row on the Procs tab, by its spell's name ("group:Revenge:dodge"). */
    private findSwitchKey(row: EngineRow): string {
        return buildGroupSwitchKey(this.spells.getSpellLabel(row.spellId) ?? string.format("%d", row.spellId), row.name ?? "");
    }

    /**
     * The buffs the rules that count ask for (the player's on a buff, any on its stacks), for the Cooldown Manager to track;
     * none while the rules are off.
     */
    listRuleBuffs(): number[] {
        if (!this.isOn()) return [];
        const buffs: number[] = [];
        for (const rule of this.listRules()) {
            const isAsked = rule.kind === "buffStacks" || (rule.kind === "buff" && rule.isOwn === true);
            if (isAsked && rule.value !== undefined && !buffs.includes(rule.value)) buffs.push(rule.value);
        }
        return buffs;
    }

    /** Did a rule whose answer the addon knows light the spell at the last look? */
    isLitNow(spellId: number): boolean {
        return this.litSpells.has(spellId);
    }

    /** The player's rules on the health that are on: lit by a service of their own, as only the game knows the health. */
    listOwnHealthRules(): ProcRule[] {
        this.ownHealthRules ??= this.settings.get("procRules").filter((rule) => rule.isOff !== true && PERCENT_TYPES.includes(rule.kind));
        return this.ownHealthRules;
    }

    /** The rules on a buff's stacks that count, the addon's and the player's: lit by a service of their own (see StackRulesService). */
    listStackRules(): BuiltInProcRule[] {
        if (this.stackRules !== undefined) return this.stackRules;
        const rules = this.listRules().filter((rule) => rule.kind === "buffStacks");
        if (this.player.getClassToken() !== undefined) this.stackRules = rules;
        return rules;
    }

    /** The group of the rule that lit the spell at the last look: its look is that row's. */
    findLitGroup(spellId: number): string | undefined {
        return this.litGroups.get(spellId);
    }

    /**
     * The rows of the spell (any rank, by its name's key, however the client writes it); undefined for a spell with no rule,
     * none for one with No glow rules only.
     */
    private findRowsOf(spellId: number): EngineRow[] | undefined {
        if (this.rowsByName === undefined) {
            const byName = new LuaMap<string, EngineRow[]>();
            // Only the spells with a rule that counts, or added, have rows, as before: one whose rules are all off goes by the game
            const addedProcs = this.listAddedProcs();
            for (const rule of this.listRules()) byName.set(this.findSpellKey(rule.spellId), []);
            for (const spellId of addedProcs) byName.set(this.findSpellKey(spellId), byName.get(this.findSpellKey(spellId)) ?? []);
            const context = {
                findSpellKey: (id: number) => this.findSpellKey(id),
                isGroupOff: (id: number, group: string) => this.isGroupOff(id, group),
            };
            const builtIn = BUILT_IN_PROC_ROWS[this.player.getClassToken() ?? ""] ?? [];
            const defaultRules = BUILT_IN_PROC_RULES[this.player.getClassToken() ?? ""] ?? [];
            const saved = convertOldSettings({ rules: this.listOldRules(), defaultRules, addedProcs }, builtIn, context);
            for (const row of listEngineRows(builtIn, saved)) byName.get(this.findSpellKey(row.spellId))?.push(row);
            this.rowsByName = byName;
        }
        return this.rowsByName.get(this.findSpellKey(spellId));
    }

    /** The procs the player added by their IDs on the Procs tab. */
    private listAddedProcs(): number[] {
        return this.settings
            .get("addedSpells")
            .filter((spell) => spell.reminderType === "proc")
            .map((spell) => spell.id);
    }

    /** Every old rule: the class's built-in ones (those the player switched off, off) and the player's. */
    private listOldRules(): BuiltInProcRule[] {
        const disabled = this.settings.get("disabledProcRules");
        const builtIn = BUILT_IN_PROC_RULES[this.player.getClassToken() ?? ""] ?? [];
        const own = this.settings.get("procRules").map((rule) => ({ ...rule, isOwn: true }));
        return [...builtIn.map((rule) => (disabled[buildProcRuleKey(rule)] === true ? { ...rule, isOff: true } : rule)), ...own];
    }

    private findSpellKey(spellId: number): string {
        return buildNameKey(this.spells.getSpellLabel(spellId) ?? string.format("%d", spellId));
    }

    /** Is the row of the spell's group switched off on the Procs tab? */
    private isGroupOff(spellId: number, group: string): boolean {
        const name = this.spells.getSpellLabel(spellId) ?? string.format("%d", spellId);
        return this.settings.get("enabledSpells")[buildGroupSwitchKey(name, group)] === false;
    }

    private isUsable(spellId: number): boolean {
        return this.spellDetails.readUsability(spellId).isUsable === true;
    }

    /**
     * Is the buff on the player: by its aura, else its icon in the Cooldown Manager; for a rule of the player's, also by the
     * addon's memory of it (cast, or seen before the fight hid it), as a missing buff is told. Out of a fight no aura is no buff.
     */
    private isBuffUp(buffId: number, isOwn = false): boolean | undefined {
        // Asked every time, for the memory to keep up (it reads the aura, and remembers it for the fight); it counts last
        const isRemembered = isOwn && this.buffState.hasAura(buffId);
        if (this.auras.readPlayerAura(buffId)?.isFound === true) return true;
        // The icon in the Cooldown Manager, where it has a say, over the memory: a buff can end before its time
        const name = this.spells.getSpellName(buffId);
        const isIconUp = name !== undefined ? this.cooldownViewer.isBuffActive(name) : undefined;
        if (isIconUp !== undefined) return isIconUp;
        if (isRemembered) return true;
        return this.player.isInCombat() ? undefined : false;
    }

    /** Is the player's assigned role in the group this one? With no role assigned (solo, or none set) it is no role. */
    private isMyRole(role: number): boolean {
        const token = GROUP_ROLE_TOKENS[role];
        return token !== undefined && this.player.getGroupRole() === token;
    }

    /**
     * A living enemy of the rule's creature type is targeted, and the spell can be cast. Where the game hides the type, the
     * spell's range check stands in for a rule that says so (a spell that hits nothing else); else nobody can tell.
     */
    private isTargetOfType(spellId: number, condition: EngineCondition): boolean | undefined {
        if (!this.player.hasEnemyTarget()) return false;
        const typeId = this.units.getCreatureTypeId("target");
        if (typeId !== undefined) return typeId === condition.value && this.isUsable(spellId);
        if (condition.isRangeFallback !== true) return undefined;
        return this.spellDetails.isInRange(spellId, "target") === true && this.isUsable(spellId);
    }
}

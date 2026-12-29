// The rows of the table of looks: the types of reminder (their default look), and the spells of the player's class that
// can have a look of their own: the buffs, the weapon buffs, the seals, the gathering trackings, the cooldowns, the procs, the group buffs with a reagent, and
// every spell of the book that has ranks. Plain lists; the window draws them.
import { type PlayerService, type SpellsService, buildNameKey, findButtonKeyItem, getItemButtonKey, readItemLook } from "@wowkit/wow";
import { describeRowSpell, isRowShown } from "../glows/proc-look-row";
import { Warrior } from "@wowkit/wow-data";
import type { AddedSpellsService } from "../glows/added-spells.service";
import type { GlowCuesService } from "../glows/glow-cues.service";
import { listClassDebuffs } from "../reminders/debuffs.constants";
import { OWN_LOOK_ROWS } from "../glows/proc-rows.constants";
import { canMissMessage, isGameLitOnly } from "../glows/proc-rows-evaluate";
import type { ProcRulesService } from "../glows/proc-rules.service";
import type { AddonLocale } from "../locale/locale.interface";
import type { TextKey } from "../locale/texts.constants";
import type { ReagentsService } from "../reagents/reagents.service";
import type { ClassBuffsService } from "../reminders/class-buffs.service";
import type { FedBuffsService } from "../reminders/fed-buffs.service";
import type { SealReminderService } from "../reminders/seal-reminder.service";
import type { TrackingReminderService } from "../reminders/tracking-reminder.service";
import { TOTEM_ELEMENTS, type TotemElement } from "../reminders/totems.constants";
import type { WeaponChoiceService } from "../reminders/weapon/weapon-choice.service";
import { ADDABLE_TYPES, TYPE_ORDER, DEFENSIVE_EXECUTE_ROW, findLowHealthRow } from "../settings/settings.constants";
import type { ReminderType, AddableType } from "../settings/settings.interface";
import type { StyleService } from "../settings/style.service";
import { findTypeTab } from "./table-tabs.constants";

/** One row of the table: a type (no spell), or a spell of a type. */
export interface StyleRow {
    reminderType: ReminderType;
    spellId: number | undefined;
    label: string;
    /** The spell's icon; none for a type. */
    iconId: number | undefined;
    /** For a cooldown or proc of the lists: its ID there (the player may give it another). */
    listId?: number;
    /** A spell the player added. */
    isAdded?: boolean;
    /** A spell of the class the character has not learned (yet): its row is faded. Undefined for a type and an item. */
    isLearned?: boolean;
    /** The low stock: the item the row is about (its `spellId` is what the item's buttons are found by). */
    itemId?: number;
    /** The ID of a spell of the lists that this row shows and changes too (the same spell, a row of its own). */
    sharesIdOf?: number;
    /** A glow only the game itself can light: what would have to know when it starts is faded on the row. */
    isFadeOnly?: boolean;
    /** A proc row whose message may stay away in a fight while it glows: its Message says so. */
    canMissMessage?: boolean;
    /** The row of a group of the proc rules ("Revenge (dodge)"): a look and a switch of its own; its group. */
    isGroupRow?: boolean;
    group?: string;
}

/** The words that name each type of reminder. */
export const TYPE_TEXTS: { [reminderType in ReminderType]: TextKey } = {
    missingBuff: "TYPE_MISSING_BUFF",
    weaponBuff: "TYPE_WEAPON_BUFF",
    missingSeal: "TYPE_MISSING_SEAL",
    missingTracking: "TYPE_MISSING_TRACKING",
    missingDebuff: "TYPE_MISSING_DEBUFF",
    totemGone: "TYPE_TOTEM_GONE",
    readyCooldown: "TYPE_READY_COOLDOWN",
    utilityCooldown: "TYPE_UTILITY_COOLDOWN",
    proc: "TYPE_PROC",
    oldRank: "TYPE_OLD_RANK",
    lowReagent: "TYPE_LOW_REAGENT",
    lowStock: "TYPE_LOW_STOCK",
};

export class StyleRowsService {
    constructor(
        private readonly player: PlayerService,
        private readonly spells: SpellsService,
        private readonly classBuffs: ClassBuffsService,
        private readonly weaponChoice: WeaponChoiceService,
        private readonly reagents: ReagentsService,
        private readonly locale: AddonLocale,
        private readonly styles: StyleService,
        private readonly glowCues: GlowCuesService,
        private readonly addedSpells: AddedSpellsService,
        private readonly sealReminder: SealReminderService,
        private readonly trackingReminder: TrackingReminderService,
        private readonly fedBuffs: FedBuffsService,
        private readonly procRules: ProcRulesService,
    ) {}

    /** The default look of each type of reminder this character has spells of (a warrior has no weapon buff to remind of). */
    listTypeRows(spellRows: StyleRow[]): StyleRow[] {
        return TYPE_ORDER.filter((reminderType) => spellRows.some((row) => row.reminderType === reminderType)).map((reminderType) => ({
            reminderType,
            spellId: undefined,
            label: this.locale.getText(TYPE_TEXTS[reminderType]),
            iconId: undefined,
        }));
    }

    /** Is it a food or drink? Many of their spells go by one name, so only the ID tells them apart. */
    isSharingName(spellId: number): boolean {
        return this.fedBuffs.isFedSpell(spellId);
    }

    /**
     * How a row shows a spell. A food or drink the player added goes by its item (the spell's name is the same for all of
     * them), and so does a weapon buff put on with an item (Rough Sharpening Stone, not Sharpen Blade).
     */
    /**
     * Is the row's spell learned? What goes through an item is never learned (undefined): having it is what counts, a food, a
     * trinket's or the Hearthstone's use.
     */
    private findLearned(spellId: number, isFromItem: boolean): boolean | undefined {
        return isFromItem || this.glowCues.isItemUse(spellId) ? undefined : this.spells.isLearned(spellId);
    }

    private readLook(
        reminderType: ReminderType,
        spellId: number,
        name: string,
        isAdded: boolean,
    ): { key: string; label: string; iconId: number | undefined; isFromItem: boolean } {
        const hasItem = isAdded && (reminderType === "weaponBuff" || this.isSharingName(spellId));
        const item = hasItem ? this.fedBuffs.findItemLook(spellId) : undefined;
        return {
            key: isAdded && this.isSharingName(spellId) ? string.format("%d", spellId) : name,
            label: item?.name ?? this.spells.getSpellLabel(spellId) ?? name,
            iconId: item?.iconId ?? this.spells.getSpellInfo(spellId)?.iconID,
            isFromItem: item !== undefined,
        };
    }

    /** The group buffs of the class's reagents, one for each spell ("Symbol of Kings (Greater Blessing of Might)"). */
    private listReagentRows(): { listId: number; label: string; reagentName: string }[] {
        const rows: { listId: number; label: string; reagentName: string }[] = [];
        for (const reagent of this.reagents.getReagentsOfClass(this.player.getClassToken())) {
            const reagentName = this.reagents.getReagentName(reagent);
            for (const listId of this.reagents.listRowIds(reagent)) {
                rows.push({
                    listId,
                    label: `${reagentName} (${this.spells.getSpellLabel(listId) ?? string.format("%d", listId)})`,
                    reagentName,
                });
            }
        }
        return rows;
    }

    /** A low reagent the player added is named as the lists' are: its reagent, as its tooltip says, and the spell. */
    private describeAddedReagentSpell(reminderType: AddableType, spellId: number): Partial<StyleRow> {
        const reagentName = reminderType === "lowReagent" ? this.reagents.findTooltipReagent(spellId) : undefined;
        const spellName = this.spells.getSpellLabel(spellId);
        return reagentName !== undefined && spellName !== undefined ? { label: `${reagentName} (${spellName})` } : {};
    }

    /** What the player added; an item of the low stock goes by what its buttons are found by, and under its own name. */
    private listAddedRows(): { reminderType: AddableType; id: number; extra: Partial<StyleRow> }[] {
        const added: { reminderType: AddableType; id: number; extra: Partial<StyleRow> }[] = [];
        for (const reminderType of ADDABLE_TYPES) {
            for (const id of this.addedSpells.listAdded(reminderType)) {
                if (reminderType !== "lowStock") {
                    const listId = this.findRuleRowId(reminderType, id);
                    added.push({ reminderType, id, extra: { isAdded: true, listId, ...this.describeAddedReagentSpell(reminderType, id) } });
                    continue;
                }
                added.push({ reminderType, id: getItemButtonKey(id), extra: { isAdded: true, ...this.describeItem(id) } });
            }
        }
        return added;
    }

    /** The spell of the added proc's row of no name, perhaps another rank: its glow goes by that one's switch (see findLookRow). */
    private findRuleRowId(reminderType: AddableType, spellId: number): number | undefined {
        return reminderType === "proc" && this.procRules.isOn() ? this.procRules.findRow(spellId, undefined)?.spellId : undefined;
    }

    /** An item's row: the item, its name and icon (its learned state is none: an item is had, not learned). */
    private describeItem(itemId: number): Partial<StyleRow> {
        const { name, iconId } = readItemLook(itemId);
        return { itemId, label: name ?? string.format("%d", itemId), iconId };
    }

    /** A named proc row's look row: the icon and learned state of its spell, or the icon of its item. */
    private describeProcRowLook(itemId: number | undefined, spellId: number): { iconId: number | undefined; isLearned?: boolean } {
        if (itemId !== undefined) return { iconId: readItemLook(itemId).iconId };
        return { iconId: this.spells.getSpellInfo(spellId)?.iconID, isLearned: this.spells.isLearned(spellId) };
    }

    /** The spells of the class that can have a look of their own, by type, then by name. A spell is listed once. */
    listSpellRows(): StyleRow[] {
        const rows: StyleRow[] = [];
        const keys = new LuaSet<string>();
        /** A spell is listed once, unless `suffix` tells two rows of one name apart (the ranks of a group buff with their reagents). */
        const add = (reminderType: ReminderType, spellId: number | undefined, extra: Partial<StyleRow> = {}, suffix?: string) => {
            if (spellId === undefined) return;
            const name = this.styles.getSpellKey(spellId);
            const look = this.readLook(reminderType, spellId, name, extra.isAdded === true);
            // A spell the player added has a row of its own even when a list has it as another type: it glows on its own too. As
            // the same type, the list's row is the one (a spell added before it was built in): it has no delete button
            // Rows are told apart by the name's key: a name the client writes two ways is one row
            const nameKey = buildNameKey(name);
            const key = this.findRowKey(reminderType, nameKey, look.key, extra.isAdded === true, suffix);
            if (keys.has(key) || (extra.isAdded === true && keys.has(`${reminderType}:${nameKey}`))) return;
            keys.add(key);
            if (extra.isAdded !== true) keys.add(`${reminderType}:${nameKey}`);
            rows.push({
                reminderType,
                spellId,
                label: suffix !== undefined ? `${look.label} (${suffix})` : look.label,
                iconId: look.iconId,
                isLearned: this.findLearned(spellId, extra.itemId !== undefined || look.isFromItem),
                ...extra,
            });
        };
        const addListed = (reminderType: ReminderType, listId: number | undefined, extra: Partial<StyleRow> = {}) => {
            if (listId === undefined) return;
            // A proc row on an item: the row goes by the item's key, under its name and icon
            const itemId = findButtonKeyItem(listId);
            if (itemId !== undefined) add(reminderType, listId, { listId, ...extra, ...this.describeItem(itemId) });
            else add(reminderType, this.addedSpells.getEffectiveId(listId), { listId, ...extra });
        };
        for (const [reminderType, ids] of this.listListedIds()) for (const id of ids) addListed(reminderType, id);
        for (const reminderType of ["readyCooldown", "utilityCooldown", "proc"] as const) {
            // With the rules, a proc's own row shows while it has a row of no name (switched off too, to switch back on); the
            // rows of its groups do the rest
            const isRuled = reminderType === "proc" && this.procRules.isOn();
            const ids = isRuled ? this.listPlainProcIds() : this.glowCues.listBuiltInIds(reminderType);
            for (const id of ids) addListed(reminderType, id, this.findPlainExtra(reminderType, id));
        }
        // A defensive at low health: the game lights it by itself, so no sound or glow time can follow it
        for (const id of this.glowCues.listLowHealthIds()) rows.push(this.createLowHealthRow(id));
        for (const { reminderType, id, extra } of this.listAddedRows()) add(reminderType, id, extra);
        // A row for each group buff of a reagent, its ranks together: each has its own look, switch and limit
        for (const { listId, label, reagentName } of this.listReagentRows()) {
            add("lowReagent", this.addedSpells.getEffectiveId(listId), { listId, label }, reagentName);
        }
        // The spells that have ranks (a spell with one rank has no "Rank" in its subtext), on a bar or not. The ranks are read
        // off the bars, by the IDs there: a rank row's ID is not one to fix
        for (const id of this.spells.listSpellBookIds()) if (this.spells.getSpellRank(id) !== undefined) add("oldRank", id);
        this.addClassRows(rows);
        rows.sort((a, b) => this.compareRows(a, b));
        return rows;
    }

    /**
     * The spells with a row of no name on the Procs tab, but a proc the player added by its ID: its row there is the added
     * one, whose X takes out both (see removeAddedProc).
     */
    private listPlainProcIds(): number[] {
        const added = this.addedSpells.listAdded("proc").map((id) => this.styles.getSpellKey(id));
        return this.procRules.listPlainSpellIds().filter((id) => !added.includes(this.styles.getSpellKey(id)));
    }

    /** The spells of the lists of the buffs and debuffs, by type: the class's buffs, weapon buffs, seals, trackings, debuffs. */
    private listListedIds(): [ReminderType, number[]][] {
        return [
            ["missingBuff", this.classBuffs.getClassBuffs().map((classBuff) => classBuff.id)],
            ["weaponBuff", this.weaponChoice.getWeaponChoices().map((entry) => entry.id)],
            ["missingSeal", this.sealReminder.listTableSeals()],
            ["missingTracking", this.trackingReminder.listTrackings()],
            ["missingDebuff", listClassDebuffs(this.player.getClassToken())],
        ];
    }

    /**
     * What tells a row apart from the others: its tab and the spell's name, a spell listed once on each tab whatever its type.
     * Each tab's row has its own switch and look, so a spell on two tabs (Bloodrage, a cooldown with a proc rule of the
     * player's) is two rows that each go their own way. An added spell has a row of its own beside the list's.
     */
    private findRowKey(reminderType: ReminderType, name: string, lookKey: string, isAdded: boolean, suffix: string | undefined): string {
        if (isAdded) return `${reminderType}:${lookKey}`;
        const tabName = `${findTypeTab(reminderType)}|${name}`;
        return suffix !== undefined ? `${tabName}|${suffix}` : tabName;
    }

    /** A defensive at low health: a row of its own ("Templar's Bulwark (low health)"), beside the one a proc rule may give the spell. */
    private createLowHealthRow(listId: number): StyleRow {
        const spellId = this.addedSpells.getEffectiveId(listId);
        return {
            reminderType: "proc",
            spellId: findLowHealthRow(listId),
            label: `${this.spells.getSpellLabel(spellId) ?? ""} (${this.locale.getText("ROW_LOW_HEALTH")})`,
            iconId: this.spells.getSpellInfo(spellId)?.iconID,
            isLearned: this.spells.isLearned(spellId),
            sharesIdOf: spellId,
            isFadeOnly: true,
        };
    }

    /** Execute in Defensive Stance: a row of its own beside the one of Execute, whose glow can do all that this one cannot. */
    private createDefensiveExecuteRow(): StyleRow {
        const stance = this.spells.getSpellLabel(Warrior.DefensiveStance) ?? "";
        return {
            reminderType: "proc",
            spellId: DEFENSIVE_EXECUTE_ROW,
            label: `${this.spells.getSpellLabel(Warrior.Execute) ?? ""} (${stance})`,
            iconId: this.spells.getSpellInfo(Warrior.Execute)?.iconID,
            isLearned: this.spells.isLearned(Warrior.Execute),
            sharesIdOf: Warrior.Execute,
            isFadeOnly: true,
        };
    }

    /**
     * With the rules on, a proc's own row on the Procs tab is fade only where the game alone lights its rows of no name in a
     * fight, as a group's row is.
     */
    private findPlainExtra(reminderType: ReminderType, spellId: number): Partial<StyleRow> {
        if (reminderType !== "proc" || !this.procRules.isOn()) return {};
        // Its ranks share the row on the tab: their rows of no name all count
        const rows = this.procRules.listRowsOf(spellId).filter((row) => row.name === undefined);
        return { isFadeOnly: isGameLitOnly(rows), canMissMessage: canMissMessage(rows) };
    }

    /**
     * While the proc rules are on, a row for each named proc row ("Revenge (dodge)"): the look of the glows it lights. The
     * built-in rows with a look of their own (Templar's Bulwark at low health) have their rows already. A row only the game
     * can light has nothing that needs to know when the glow starts.
     */
    private listGroupRows(): StyleRow[] {
        if (!this.procRules.isOn()) return [];
        const rows: StyleRow[] = [];
        for (const procRow of this.procRules.listRows()) {
            const group = procRow.name;
            // A built-in row on an item shows while the item is in the bags: a row for each Healthstone would crowd the tab
            if (group === undefined || OWN_LOOK_ROWS[procRow.id] !== undefined || !isRowShown(procRow)) continue;
            const rowId = this.styles.findGroupRowId(procRow.spellId, group);
            if (rows.some((row) => row.spellId === rowId)) continue;
            // Its ranks share the row: their rows of this name all count
            const sameRows = this.procRules.listRowsOf(procRow.spellId).filter((row) => row.name === group);
            rows.push({
                reminderType: "proc",
                spellId: rowId,
                label: `${describeRowSpell(this.spells, procRow.spellId) ?? ""} (${group})`,
                ...this.describeProcRowLook(procRow.itemId, procRow.spellId),
                sharesIdOf: procRow.spellId,
                isGroupRow: true,
                group,
                isFadeOnly: isGameLitOnly(sameRows),
                canMissMessage: canMissMessage(sameRows),
            });
        }
        return rows;
    }

    /** The rows of no spell a class has: a warrior's Execute in Defensive Stance, a shaman's elements of the totems gone. */
    private addClassRows(rows: StyleRow[]): void {
        const classToken = this.player.getClassToken();
        if (classToken === "WARRIOR") rows.push(this.createDefensiveExecuteRow());
        rows.push(...this.listGroupRows());
        if (classToken === "SHAMAN") for (const element of TOTEM_ELEMENTS) rows.push(this.createTotemRow(element));
    }

    /** An element's row of the totems that are gone: its look holds whichever totem of it the player drops. */
    private createTotemRow(element: TotemElement): StyleRow {
        return {
            reminderType: "totemGone",
            spellId: element.rowId,
            label: this.locale.getText(element.text),
            iconId: this.spells.getSpellInfo(element.iconSpell)?.iconID,
        };
    }

    private compareRows(a: StyleRow, b: StyleRow): number {
        const byType = TYPE_ORDER.indexOf(a.reminderType) - TYPE_ORDER.indexOf(b.reminderType);
        if (byType !== 0) return byType;
        // The elements in the order of their slots: fire, earth, water, air
        if (a.reminderType === "totemGone") return -(a.spellId ?? 0) - -(b.spellId ?? 0);
        return a.label < b.label ? -1 : a.label > b.label ? 1 : 0;
    }
}

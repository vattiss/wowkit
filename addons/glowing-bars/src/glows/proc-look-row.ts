// The row of the table whose look and switch a proc row has: a built-in one's own (Templar's Bulwark), a named row's group
// row ("Revenge (dodge)"), else its spell's. Two rows of a spell lit at once each glow in their own look, by this row.
import { findButtonKeyItem, hasItemInBags, readItemLook, type SpellsService } from "@wowkit/wow";
import type { AddonSettingsService } from "../settings/settings.interface";
import type { StyleService } from "../settings/style.service";
import { buildGroupSwitchKey } from "./proc-rules.interface";
import type { ProcRulesService } from "./proc-rules.service";
import { OWN_LOOK_ROWS } from "./proc-rows.constants";
import { isOwnRowId, type ProcRow } from "./proc-rows.interface";

/** What finding the row asks: the switches, the spell's name and own row, the group rows' IDs. */
export interface LookRowGame {
    procRules: ProcRulesService;
    settings: AddonSettingsService;
    spells: SpellsService;
    styles: StyleService;
}

/** The name of what a row lights: its spell's, or its item's (by the item's button key). */
export function describeRowSpell(spells: SpellsService, spellId: number): string | undefined {
    const itemId = findButtonKeyItem(spellId);
    return itemId !== undefined ? readItemLook(itemId).name : spells.getSpellLabel(spellId);
}

/**
 * A named row's switch on the Procs tab: by its spell's name ("group:Revenge:dodge"); an item's by the item's ID
 * ("group:item:8008:low mana"), as the game knows an item's name only once it has seen the item.
 */
export function buildRowSwitchKey(spells: SpellsService, spellId: number, name: string): string {
    const itemId = findButtonKeyItem(spellId);
    const label = itemId !== undefined ? string.format("item:%d", itemId) : (spells.getSpellLabel(spellId) ?? string.format("%d", spellId));
    return buildGroupSwitchKey(label, name);
}

/** Is the row on the Procs tab and the Suggested card? A built-in row on an item only while the item is in the bags. */
export function isRowShown(row: ProcRow): boolean {
    return row.itemId === undefined || isOwnRowId(row.id) || hasItemInBags(row.itemId);
}

/** The look row of the proc row; `plainId` for a row of no name (the spell as it shows); undefined while switched off. */
export function findLookRow(row: ProcRow, plainId: number, game: LookRowGame): number | undefined {
    const enabled = game.settings.get("enabledSpells");
    const ownRow = OWN_LOOK_ROWS[row.id];
    if (ownRow !== undefined) return enabled[string.format("%d", ownRow)] === false ? undefined : ownRow;
    // The spell's switch, while its own row shows on the Procs tab, is every one of its rows'
    if (enabled[string.format("%d", row.spellId)] === false && game.procRules.hasOwnRow(row.spellId)) return undefined;
    if (row.name === undefined || row.name === "") return plainId;
    if (enabled[buildRowSwitchKey(game.spells, row.spellId, row.name)] === false) return undefined;
    return game.styles.findGroupRowId(row.spellId, row.name);
}

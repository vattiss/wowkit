// The settings of the addon's own windows and buttons: the table of looks, and the button at the minimap.
import type { AddonSettings, TableTab } from "./settings.interface";

/** The tabs of the table of looks, which a saved tab has to be one of. */
const TABLE_TAB_KEYS: TableTab[] = ["buffs", "debuffs", "cooldowns", "procs", "consumables", "oldRanks", "sounds", "help"];

/** The keys of these settings. */
type ViewKey = "isTableAdvanced" | "tableTab" | "shownUnlearned" | "isMinimapButtonShown" | "minimapButtonAngle";

/**
 * The table of looks opens in its Basic view, on its first tab, the spells not learned yet left out (a new table each time);
 * the minimap button is shown, at the bottom left of the minimap.
 */
export function createViewSettings(): Pick<AddonSettings, ViewKey> {
    return { isTableAdvanced: false, tableTab: "buffs", shownUnlearned: {}, isMinimapButtonShown: true, minimapButtonAngle: 225 };
}

/** A tab no longer known, or a place that is not a number, is the default again. */
export function repairViewSettings(values: AddonSettings, defaults: AddonSettings): void {
    if (!TABLE_TAB_KEYS.includes(values.tableTab)) values.tableTab = defaults.tableTab;
    if (type(values.minimapButtonAngle) !== "number") values.minimapButtonAngle = defaults.minimapButtonAngle;
}

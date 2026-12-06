// The settings of the proc rules, old and new: their defaults and their repair, kept together.
import { repairProcRules } from "../glows/proc-rules.interface";
import { createProcRows, repairProcRows } from "../glows/proc-rows.interface";
import type { AddonSettings } from "./settings.interface";

export type ProcRuleSettings = Pick<AddonSettings, "procRules" | "disabledProcRules" | "procRows">;

/** The proc rules: none of the player's, none of the built-in ones switched off, no rows (new tables each time). */
export function createProcRuleSettings(): ProcRuleSettings {
    return { procRules: [], disabledProcRules: {}, procRows: createProcRows() };
}

/** The proc rule settings as saved, kept only as far as they make sense. */
export function repairProcRuleSettings(values: ProcRuleSettings): void {
    values.procRules = repairProcRules(values.procRules);
    values.procRows = repairProcRows(values.procRows);
    if (type(values.disabledProcRules) !== "table") values.disabledProcRules = {};
}

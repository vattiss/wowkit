// How few of a reagent or an item is running low: the limit of its own row in the table, else the one its row starts at
// (a reagent's own, Divine Intervention's), else that of its type's row.
import { findReagentRowEntry } from "../reagents/reagents.service";
import { REAGENTS } from "../reagents/reagents.constants";
import type { AddonSettingsService, ReminderType } from "../settings/settings.interface";

/** The types with a limit, and the setting that holds the limit of the type. */
const TYPE_LIMITS = { lowReagent: "reagentBelow", lowStock: "stockBelow" } as const;

/** The limits rows start at where their type's would not fit, by "type:entry": the rows of a reagent of a limit of its own. */
const ROW_LIMITS = new LuaMap<string, number>();
for (const reagent of REAGENTS) {
    if (reagent.defaultLimit === undefined) continue;
    for (const spellId of reagent.spells) ROW_LIMITS.set(`lowReagent:${findReagentRowEntry(spellId)}`, reagent.defaultLimit);
}

export class BelowLimitsService {
    constructor(private readonly settings: AddonSettingsService) {}

    /** Does this type have a limit? */
    hasLimit(reminderType: ReminderType): reminderType is keyof typeof TYPE_LIMITS {
        return reminderType === "lowReagent" || reminderType === "lowStock";
    }

    /** The limit of a type; with `entry`, that of a row of it ("2512"). */
    getLimit(reminderType: keyof typeof TYPE_LIMITS, entry?: string): number {
        const own = entry !== undefined ? this.settings.get("belowLimits")[`${reminderType}:${entry}`] : undefined;
        return own ?? this.getDefaultLimit(reminderType, entry);
    }

    /** Sets the limit of a type, or of a row of it; a row at the limit it starts at keeps none of its own. */
    setLimit(reminderType: keyof typeof TYPE_LIMITS, entry: string | undefined, limit: number): void {
        if (entry === undefined) return this.settings.change(TYPE_LIMITS[reminderType], limit);
        const belowLimits = { ...this.settings.get("belowLimits") };
        belowLimits[`${reminderType}:${entry}`] = limit === this.getDefaultLimit(reminderType, entry) ? undefined : limit;
        this.settings.change("belowLimits", belowLimits);
    }

    /** The limit a row starts at: its own where it has one (a reagent's), else its type's. */
    private getDefaultLimit(reminderType: keyof typeof TYPE_LIMITS, entry: string | undefined): number {
        const rowLimit = entry !== undefined ? ROW_LIMITS.get(`${reminderType}:${entry}`) : undefined;
        return rowLimit ?? this.settings.get(TYPE_LIMITS[reminderType]);
    }
}

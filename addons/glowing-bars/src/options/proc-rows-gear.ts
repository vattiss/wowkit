// The gear of a proc row on the Procs tab, in the Rules column while the proc rules are on: its tooltip says what lights
// the row ("Glowing when:", a rule set a line), and a click opens the row's rules window. Bright for a row of the player's or a built-in row they changed, dim for one
// as the addon made it.
import type { SpellsService } from "@wowkit/wow";
import type { AddonLocale } from "../locale/locale.interface";
import type { ProcRulesService } from "../glows/proc-rules.service";
import { OWN_LOOK_ROWS } from "../glows/proc-rows.constants";
import type { EngineRow } from "../glows/proc-rows-engine";
import { OWN_ROW_PREFIX } from "../glows/proc-rows.interface";
import { describeRuleSet } from "./proc-rule-words";
import { findCenteredX, GEAR_DIM_ALPHA, GEAR_SIZE, GEAR_TEXTURE, type Column } from "./style-table.constants";
import type { StyleRow } from "./style-rows.service";
import type { ProcRowWindow } from "./proc-row-window";

/** A rule set switched off, greyed in the tooltip. */
const DISABLED_LINE = "|cff808080%s|r";

/** Is it the player's row, or a built-in one they changed? */
function isChangedRow(row: EngineRow): boolean {
    return row.isChanged === true || string.sub(row.id, 1, OWN_ROW_PREFIX.length) === OWN_ROW_PREFIX;
}

export class ProcRowsGear {
    constructor(
        private readonly locale: AddonLocale,
        private readonly spells: SpellsService,
        private readonly procRules: ProcRulesService,
        private readonly window: ProcRowWindow,
    ) {}

    /** Does the Procs tab have the Rules column: while the proc rules are on. */
    isShown(): boolean {
        return this.procRules.isOn();
    }

    createGear(frame: Frame, getRow: () => StyleRow | undefined): Button {
        const gear = CreateFrame("Button", undefined, frame);
        gear.SetSize(GEAR_SIZE, GEAR_SIZE);
        gear.SetNormalTexture(GEAR_TEXTURE);
        gear.SetScript("OnEnter", () => {
            const row = getRow();
            const procRow = row !== undefined ? this.findProcRow(row) : undefined;
            if (procRow === undefined) return;
            GameTooltip.SetOwner(gear, "ANCHOR_RIGHT");
            GameTooltip.SetText(this.describeRow(procRow), 1, 1, 1, 1, true);
            GameTooltip.Show();
        });
        gear.SetScript("OnLeave", () => GameTooltip.Hide());
        gear.SetScript("OnClick", () => {
            const row = getRow();
            const procRow = row !== undefined ? this.findProcRow(row) : undefined;
            if (procRow !== undefined) this.window.open(procRow.id);
        });
        return gear;
    }

    /** Shown on a row of the Procs tab that is a proc row, in the Rules column. */
    fillGear(gear: Button, frame: Frame, row: StyleRow, column: Column): void {
        const procRow = this.findProcRow(row);
        gear.SetShown(procRow !== undefined);
        if (procRow === undefined) return;
        gear.ClearAllPoints();
        gear.SetPoint("LEFT", frame, "LEFT", findCenteredX(column, GEAR_SIZE), 0);
        gear.SetAlpha(isChangedRow(procRow) ? 1 : GEAR_DIM_ALPHA);
    }

    /**
     * The proc row a row of the table shows, while the rules are on: a built-in row with a look of its own (Templar's
     * Bulwark at low health) by that look, any other by its spell and name.
     */
    private findProcRow(row: StyleRow): EngineRow | undefined {
        if (row.reminderType !== "proc" || row.spellId === undefined || !this.procRules.isOn()) return undefined;
        for (const [rowId, lookId] of pairs(OWN_LOOK_ROWS)) if (lookId === row.spellId) return this.procRules.findRowById(rowId as string);
        return this.procRules.findRow(row.sharesIdOf ?? row.spellId, row.group);
    }

    private describeRow(row: EngineRow): string {
        const lines = [this.locale.getText("RULES_GLOWING_WHEN")];
        if (row.ruleSets.length === 0) lines.push(this.locale.getText("RULES_NONE"));
        for (const ruleSet of row.ruleSets) {
            const words = describeRuleSet(ruleSet, this.locale, this.spells);
            const disabled = string.format(this.locale.getText("RULE_SET_DISABLED"), words);
            lines.push(ruleSet.isOff === true ? string.format(DISABLED_LINE, disabled) : words);
        }
        return lines.join("\n");
    }
}

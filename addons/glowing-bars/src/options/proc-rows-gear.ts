// The gear of a proc row on the Procs tab, in the Rules column while the proc rules are on: its tooltip says what lights
// the row ("Glowing when:", a rule set a line), and a click opens the row's rules window. Bright for a row of the player's
// or a built-in row they changed, dim for one as the addon made it. A spell whose rules were converted to rows that may glow
// otherwise is marked "Check this spell": a warning icon on the gear, a line in its tooltip, until its window is opened.
import type { SpellsService } from "@wowkit/wow";
import type { AddonLocale } from "../locale/locale.interface";
import type { ProcRulesService } from "../glows/proc-rules.service";
import { OWN_LOOK_ROWS } from "../glows/proc-rows.constants";
import type { EngineRow } from "../glows/proc-rows-engine";
import { isOwnRowId } from "../glows/proc-rows.interface";
import { findWindow } from "./find-window";
import { describeRuleSet } from "./proc-rule-words";
import { ALERT_ICON, findCenteredX, GEAR_DIM_ALPHA, GEAR_SIZE, GEAR_TEXTURE, type Column } from "./style-table.constants";
import type { StyleRow } from "./style-rows.service";
import type { ProcRowWindow } from "./proc-row-window";

/** A rule set switched off, greyed in the tooltip. */
const DISABLED_LINE = "|cff808080%s|r";
const CHECK_LINE = "|cffff8020%s|r";
const ALERT_SIZE = 14;

/** Is it the player's row, or a built-in one they changed? */
function isChangedRow(row: EngineRow): boolean {
    return row.isChanged === true || isOwnRowId(row.id);
}

export class ProcRowsGear {
    /** The warning icon of each gear, shown on a spell to check. */
    private readonly alerts = new LuaMap<Button, Texture>();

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
        const alert = gear.CreateTexture(undefined, "OVERLAY");
        alert.SetSize(ALERT_SIZE, ALERT_SIZE);
        alert.SetPoint("RIGHT", gear, "LEFT", 0, 0);
        alert.SetTexture(ALERT_ICON);
        alert.Hide();
        this.alerts.set(gear, alert);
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

    /** Is it a row of the player's own: the X of the Actions column deletes it. */
    isOwnRow(row: StyleRow): boolean {
        const procRow = this.findProcRow(row);
        return procRow !== undefined && isOwnRowId(procRow.id);
    }

    /** The X of a row of the player's own: deletes it once asked, over the table its frame is in. */
    deleteOwnRow(row: StyleRow, frame: Frame): void {
        const procRow = this.findProcRow(row);
        if (procRow !== undefined && isOwnRowId(procRow.id)) this.window.deleteRow(procRow.id, findWindow(frame));
    }

    /** Shown on a row of the Procs tab that is a proc row, in the Rules column. */
    fillGear(gear: Button, frame: Frame, row: StyleRow, column: Column): void {
        const procRow = this.findProcRow(row);
        gear.SetShown(procRow !== undefined);
        if (procRow === undefined) return;
        gear.ClearAllPoints();
        gear.SetPoint("LEFT", frame, "LEFT", findCenteredX(column, GEAR_SIZE), 0);
        const isMarked = this.procRules.isCheckSpell(procRow.spellId);
        this.alerts.get(gear)?.SetShown(isMarked);
        gear.SetAlpha(isMarked || isChangedRow(procRow) ? 1 : GEAR_DIM_ALPHA);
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
        if (this.procRules.isCheckSpell(row.spellId)) lines.unshift(string.format(CHECK_LINE, this.locale.getText("TIP_CHECK_SPELL")));
        if (row.ruleSets.length === 0) lines.push(this.locale.getText("RULES_NONE"));
        for (const ruleSet of row.ruleSets) {
            const words = describeRuleSet(ruleSet, this.locale, this.spells);
            const disabled = string.format(this.locale.getText("RULE_SET_DISABLED"), words);
            lines.push(ruleSet.isOff === true ? string.format(DISABLED_LINE, disabled) : words);
        }
        return lines.join("\n");
    }
}

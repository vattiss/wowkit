// Why a proc glows, in its spell's (or item's) tooltip while the proc rules are on (beta): the row that lights it and the rule
// set that holds, worded as the rules window words it ("Glowing because: Fire Blast (Heating Up): In range AND ..."; a built-in
// row says so). A rule set only the game can light in a fight says it may glow there. One line a row lit; none while dark.
import type { OnAddonLoaded } from "@wowkit/core";
import { getItemButtonKey, type SpellsService, type TooltipService } from "@wowkit/wow";
import type { AddonLocale } from "../locale/locale.interface";
import type { ProcRulesService } from "../glows/proc-rules.service";
import { OWN_ROW_PREFIX } from "../glows/proc-rows.interface";
import type { EngineRow } from "../glows/proc-rows-engine";
import { describeRuleSet } from "./proc-rule-words";
import { describeRowSpell } from "../glows/proc-look-row";

/** The row's spell and name in brackets, "(built-in)" after a row of the addon's. */
export function describeRow(row: EngineRow, locale: AddonLocale, spells: SpellsService): string {
    const label = describeRowSpell(spells, row.spellId) ?? string.format("%d", row.spellId);
    const named = row.name !== undefined ? `${label} (${row.name})` : label;
    const isOwn = string.sub(row.id, 1, OWN_ROW_PREFIX.length) === OWN_ROW_PREFIX;
    return isOwn ? named : string.format(locale.getText("ROW_BUILT_IN"), named);
}

export class ProcGlowTooltipService implements OnAddonLoaded {
    constructor(
        private readonly tooltips: TooltipService,
        private readonly procRules: ProcRulesService,
        private readonly spells: SpellsService,
        private readonly locale: AddonLocale,
    ) {}

    onAddonLoaded(): void {
        this.tooltips.addSpellLines((spellId) => this.describeGlow(spellId));
        // A row on an item is kept under the item's button key
        this.tooltips.addItemLines((itemId) => this.describeGlow(getItemButtonKey(itemId)));
    }

    /** The lines of the rows that light the spell now, one under the other; none while it is dark or the rules are off. */
    describeGlow(spellId: number): string | undefined {
        if (!this.procRules.isOn()) return undefined;
        const lines: string[] = [];
        for (const row of this.procRules.listRowsOf(spellId)) {
            const lit = this.procRules.findLitRuleSet(row.id);
            const ruleSet = lit !== undefined ? row.ruleSets[lit.index] : undefined;
            if (lit === undefined || ruleSet === undefined) continue;
            const text = lit.isHidden ? "TOOLTIP_MAY_GLOW" : "TOOLTIP_GLOWING_BECAUSE";
            const words = describeRuleSet(ruleSet, this.locale, this.spells);
            lines.push(string.format(this.locale.getText(text), describeRow(row, this.locale, this.spells), words));
        }
        return lines.length > 0 ? lines.join("\n") : undefined;
    }
}

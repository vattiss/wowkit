// The Log of the proc rules (beta): for each rule set with Log on, in a fight, a chat line when its answer hangs on what the
// addon can't read there: the conditions the game decides ("Heating Up: 3 or more stacks is decided by the game in combat")
// and the ones it can't tell ("Buff up: Hot Streak unknown in combat (not in the Cooldown Manager)"). Once a fight, and again
// only when it changes.
import { Interval } from "@wowkit/core";
import type { MessagesService } from "@wowkit/ui";
import type { PlayerService, SpellsService } from "@wowkit/wow";
import type { AddonLocale } from "../locale/locale.interface";
import type { ProcRulesService } from "../glows/proc-rules.service";
import type { EngineRow, EngineRuleSet } from "../glows/proc-rows-engine";
import { isGameDecided } from "../glows/proc-rows-evaluate";
import { isBuffType } from "./proc-condition-choices";
import { describeRow } from "./proc-glow-tooltip.service";
import { describeProcCondition } from "./proc-rule-words";

export class ProcRulesLogService {
    /** The line said last for each rule set this fight, by its row and place. */
    private readonly said = new LuaMap<string, string>();

    constructor(
        private readonly procRules: ProcRulesService,
        private readonly player: PlayerService,
        private readonly spells: SpellsService,
        private readonly messages: MessagesService,
        private readonly locale: AddonLocale,
    ) {}

    @Interval(1000)
    writeLog(): void {
        if (!this.procRules.isOn() || !this.player.isInCombat()) return this.forgetSaid();
        // No closure a row: this runs each second of a fight
        for (const row of this.procRules.listRows()) {
            for (let index = 0; index < row.ruleSets.length; index++) {
                const ruleSet = row.ruleSets[index]!;
                if (ruleSet.isLogged === true && ruleSet.isOff !== true) this.writeRuleSet(row, index, ruleSet);
            }
        }
    }

    /** Says the rule set's line when it differs from the one said last this fight. */
    private writeRuleSet(row: EngineRow, index: number, ruleSet: EngineRuleSet): void {
        const key = `${row.id}:${index}`;
        const line = this.describeHidden(row, ruleSet);
        if (line === this.said.get(key)) return;
        if (line === undefined) {
            this.said.delete(key);
            return;
        }
        this.messages.say(line);
        this.said.set(key, line);
    }

    /** A new fight says each line again. */
    private forgetSaid(): void {
        for (const [key] of this.said) this.said.delete(key);
    }

    /** What the addon can't read of the rule set now, after its row; none when it reads it all. */
    private describeHidden(row: EngineRow, ruleSet: EngineRuleSet): string | undefined {
        const reasons: string[] = [];
        for (const condition of ruleSet.conditions) {
            const words = describeProcCondition(condition, this.locale, this.spells);
            if (isGameDecided(condition)) reasons.push(string.format(this.locale.getText("LOG_GAME_DECIDES"), words));
            else if (this.procRules.judgeCondition(row.spellId, condition) === undefined) {
                const text = isBuffType(condition.type) ? "LOG_UNKNOWN_CDM" : "LOG_UNKNOWN";
                reasons.push(string.format(this.locale.getText(text), words));
            }
        }
        if (reasons.length === 0) return undefined;
        return `${describeRow(row, this.locale, this.spells)}: ${reasons.join(this.locale.getText("LOG_JOIN"))}`;
    }
}

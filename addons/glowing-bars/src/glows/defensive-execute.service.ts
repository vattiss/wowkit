// Execute in Defensive Stance. The game calls it unusable there, whatever the target's health, and hides that health from
// addons, so nothing can tell when it could be used after a change of stance. The game can still do it itself: the glow is
// lit on the button all the while, and its opacity comes from the target's hidden health through a curve (see
// ValueCurvesService), so it shows only on a low target. Its message, if the player wants one, does the same. The addon
// never learns whether they show: no sound and no glow time can follow them. The table fades those on this row.
import { Interval } from "@wowkit/core";
import { EXECUTE_HEALTH_RULE } from "./proc-rules.constants";
import { isBuiltInRuleOff } from "./proc-rules.interface";
import type {
    ActionBarsService,
    ButtonGlow,
    GlowService,
    NoticeService,
    PlayerService,
    SpellsService,
    ValueCurvesService,
    BarKeysService,
} from "@wowkit/wow";
import { Warrior } from "@wowkit/wow-data";
import type { IdleService } from "../character/idle.service";
import type { AddonLocale } from "../locale/locale.interface";
import { DEFENSIVE_EXECUTE_ROW } from "../settings/settings.constants";
import type { AddonSettingsService, Style } from "../settings/settings.interface";
import type { StyleService } from "../settings/style.service";
import { findWords } from "../tick/message-words";
import { findGlowTargets } from "./glow-place";
import { createWhenState, isTalentTreeOn, readWhenState } from "../tick/when-state";

/** The curve ends here: its short ramp is over at 20%, where Execute can be used. */
const CURVE_END_PERCENT = 22;

export class DefensiveExecuteService {
    private glow: ButtonGlow | undefined;
    /** The animation and place (Glow on) the glow was made for. */
    private glowKind: string | undefined;
    private readonly whenState = createWhenState();
    /** The one spell of the glow: the same list at every look. */
    private readonly spellIds: number[] = [];
    /** Did this service put its message up? The faded text is one for every service: only its own is taken down. */
    private isTextShown = false;

    constructor(
        private readonly player: PlayerService,
        private readonly spells: SpellsService,
        private readonly actionBars: ActionBarsService,
        private readonly glows: GlowService,
        private readonly notice: NoticeService,
        private readonly curves: ValueCurvesService,
        private readonly styles: StyleService,
        private readonly settings: AddonSettingsService,
        private readonly locale: AddonLocale,
        private readonly idle: IdleService,
        private readonly barKeys: BarKeysService,
    ) {}

    /** The opacity is only true for a moment: it is asked of the game again and again. */
    @Interval(500)
    updateGlow(): void {
        const spellId = this.findExecute();
        const style = this.styles.getStyle("proc", DEFENSIVE_EXECUTE_ROW);
        const alpha =
            spellId !== undefined && readWhenState(this.player, this.whenState)[style.when] && isTalentTreeOn(this.player, style.talentTree)
                ? this.curves.getHealthAlpha("target", CURVE_END_PERCENT, "below", style.glowPercent / 100)
                : undefined;
        if (spellId === undefined || alpha === undefined) {
            this.glow?.clear();
            this.clearText();
            return;
        }
        this.updateText(style);
        const glow = this.takeGlow(style);
        this.spellIds[0] = spellId;
        glow.show(this.spellIds, style.color);
        glow.setAlpha(alpha);
    }

    /** Its message, if the player wants one: as hidden from the addon as the glow is. */
    private updateText(style: Style): void {
        const alpha = style.isMessageOn ? this.curves.getHealthAlpha("target", CURVE_END_PERCENT, "below") : undefined;
        if (alpha === undefined) {
            this.clearText();
            return;
        }
        const choice = this.styles.getMessageTextChoice("proc", DEFENSIVE_EXECUTE_ROW);
        const name = this.spells.getSpellLabel(Warrior.Execute);
        const { words } = findWords(choice, style.messageText, this.locale.getText("TEXT_PROC"), name);
        const text = this.styles.applyTextColor(style.messageColor ?? style.color, words);
        this.notice.showFadedText(text, alpha, { scale: this.settings.get("messageSize") / 100, top: this.settings.get("messageTop") });
        this.isTextShown = true;
    }

    private clearText(): void {
        if (!this.isTextShown) return;
        this.notice.clearFadedText();
        this.isTextShown = false;
    }

    /** The Execute to light: learned, on a bar and switched on, in Defensive Stance with a living enemy targeted. */
    private findExecute(): number | undefined {
        if (this.player.getClassToken() !== "WARRIOR" || !this.player.hasEnemyTarget()) return undefined;
        if (!this.settings.get("isProcEnabled") || this.settings.get("isDisabled") || this.idle.shouldStayIdle(false)) return undefined;
        if (this.settings.get("enabledSpells")[string.format("%d", DEFENSIVE_EXECUTE_ROW)] === false) return undefined;
        // Its rule switched off on the Proc rules tab (with the rules on)
        if (isBuiltInRuleOff(this.settings, EXECUTE_HEALTH_RULE)) return undefined;
        const spellId = this.spells.resolve(Warrior.Execute);
        if (spellId === undefined || !this.actionBars.isOnBars(spellId)) return undefined;
        return this.isInDefensiveStance() ? spellId : undefined;
    }

    private isInDefensiveStance(): boolean {
        return this.player.listShapeshiftForms().some((form) => form.isActive === true && form.spellId === Warrior.DefensiveStance);
    }

    /** The glow of its look's animation and place (its Glow on): one made for another goes out. */
    private takeGlow(style: Style): ButtonGlow {
        const kind = `${style.animation}:${style.glowOn ?? "both"}`;
        if (this.glow !== undefined && this.glowKind === kind) return this.glow;
        this.glow?.clear();
        const { isOnBars, extraTargets } = findGlowTargets(style.glowOn);
        const isShown = (button: ActionButton) => isOnBars && this.isBarShown(button);
        this.glow = this.glows.createButtonGlow(`defensiveExecute:${kind}`, style.animation, isShown, extraTargets);
        this.glowKind = kind;
        return this.glow;
    }

    private isBarShown(button: ActionButton): boolean {
        if (!this.settings.get("shouldGlowOnMacros") && this.actionBars.isMacroButton(button)) return false;
        const bar = this.barKeys.getBarKey(button);
        return bar === undefined || this.settings.get("barsThatGlow")[bar] !== false;
    }
}

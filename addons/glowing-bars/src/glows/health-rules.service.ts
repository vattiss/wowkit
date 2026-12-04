// The player's proc rules on the health and the mana (beta): "glow Holy Light while my health is at or below 35%". The game
// hides the health and the mana from addons, so, as with Templar's Bulwark, the glow is lit while the spell is ready and the game fades it through
// a curve: it shows only below the percent. A spell a rule the addon can read lit already has nothing to add. Each rule
// glows with the look of its group's row ("Holy Light (my health below 35%)"), where nothing that needs to know when the glow
// starts (sound, repeat, glow time) can be set; one message at a time, the first rule's, as faded as its glow.
import { Interval } from "@wowkit/core";
import type {
    ActionBarsService,
    BarKeysService,
    ButtonGlow,
    GlowService,
    HiddenAlpha,
    NoticeService,
    PlayerService,
    SpellsService,
    ValueCurvesService,
} from "@wowkit/wow";
import type { IdleService } from "../character/idle.service";
import type { AddonLocale } from "../locale/locale.interface";
import type { AddonSettingsService, Style } from "../settings/settings.interface";
import type { StyleService } from "../settings/style.service";
import { findWords } from "../tick/message-words";
import { createWhenState, isTalentTreeOn, readWhenState } from "../tick/when-state";
import type { GlowCuesService } from "./glow-cues.service";
import { buildGroupSwitchKey, findGlowOnlyGroup, type ProcRule } from "./proc-rules.interface";
import { findGlowTargets } from "./glow-place";
import type { ProcRulesService } from "./proc-rules.service";

/** The name this service puts its faded line up by. */
const TEXT_OWNER = "healthRules";
/** The curve's short ramp ends this far below the percent, where the glow is full. */
const CURVE_RAMP = 2;
/** The classes with no mana: a rule on the mana never holds for them (the game would say 0%). */
const NO_MANA_CLASSES = ["WARRIOR", "ROGUE", "DEATHKNIGHT"];

/** A rule's glow: the glow of its animation and place (its kind), and its one spell in a list kept for it. */
interface RuleGlow {
    glow: ButtonGlow;
    kind: string;
    spellIds: number[];
}

export class HealthRulesService {
    /** Each rule's glow, by its spell and group. */
    private readonly glows = new LuaMap<string, RuleGlow>();
    private readonly litKeys = new LuaSet<string>();
    private readonly whenState = createWhenState();
    private isTextShown = false;

    constructor(
        private readonly procRules: ProcRulesService,
        private readonly glowCues: GlowCuesService,
        private readonly player: PlayerService,
        private readonly spells: SpellsService,
        private readonly actionBars: ActionBarsService,
        private readonly glowService: GlowService,
        private readonly notice: NoticeService,
        private readonly curves: ValueCurvesService,
        private readonly styles: StyleService,
        private readonly settings: AddonSettingsService,
        private readonly locale: AddonLocale,
        private readonly idle: IdleService,
        private readonly barKeys: BarKeysService,
    ) {}

    /** The opacity is only true for a moment: it is asked of the game again and again. */
    @Interval(250)
    updateGlows(): void {
        for (const key of this.litKeys) this.litKeys.delete(key);
        let hasText = false;
        if (this.isAllowed()) {
            for (const rule of this.procRules.listOwnHealthRules()) hasText = this.showRule(rule, hasText) || hasText;
        }
        for (const [key, ruleGlow] of this.glows) if (!this.litKeys.has(key)) ruleGlow.glow.clear();
        if (!hasText) this.clearText();
    }

    private isAllowed(): boolean {
        if (!this.procRules.isOn() || !this.settings.get("isProcEnabled") || this.settings.get("isDisabled")) return false;
        return !this.idle.shouldStayIdle(false);
    }

    /** Lights the rule's glow if its spell is ready on a bar and nothing else lit it; returns whether it put a message up. */
    private showRule(rule: ProcRule, hasText: boolean): boolean {
        const spellId = this.findReadySpell(rule);
        if (spellId === undefined) return false;
        const group = findGlowOnlyGroup(rule);
        const name = this.spells.getSpellLabel(rule.spellId) ?? string.format("%d", rule.spellId);
        if (this.settings.get("enabledSpells")[buildGroupSwitchKey(name, group)] === false) return false;
        const style = this.styles.getGroupStyle(rule.spellId, group);
        if (!readWhenState(this.player, this.whenState)[style.when] || !isTalentTreeOn(this.player, style.talentTree)) return false;
        const percent = (rule.value ?? 0) + CURVE_RAMP;
        const alpha = this.readAlpha(rule, percent, style.glowPercent / 100);
        if (alpha === undefined) return false;
        // One glow for a group, as one row: every rule of the spell (any rank) with that group lights the same
        const key = `${name}:${group}`;
        const ruleGlow = this.takeGlow(key, style);
        ruleGlow.spellIds[0] = spellId;
        ruleGlow.glow.show(ruleGlow.spellIds, style.color);
        ruleGlow.glow.setAlpha(alpha);
        this.litKeys.add(key);
        return !hasText && this.showText(spellId, style, rule, percent);
    }

    /** The rule's health or mana through the curve, at this strength; undefined when the client cannot do it. */
    private readAlpha(rule: ProcRule, percent: number, strength: number): HiddenAlpha | undefined {
        if (rule.kind === "myMana") return this.curves.getManaAlpha(percent, "below", strength);
        return this.curves.getHealthAlpha(rule.kind === "targetHealth" ? "target" : "player", percent, "below", strength);
    }

    /**
     * The spell the rule may light: switched on, learned, on a bar, off its cooldown, lit by no rule the addon can read, with
     * its unit there; undefined when not.
     */
    private findReadySpell(rule: ProcRule): number | undefined {
        if (this.settings.get("enabledSpells")[string.format("%d", rule.spellId)] === false) return undefined;
        const spellId = this.spells.resolve(rule.spellId);
        if (spellId === undefined || !this.actionBars.isOnBars(spellId) || this.glowCues.isOnCooldown(spellId)) return undefined;
        return this.procRules.isLitNow(spellId) || !this.hasUnit(rule) ? undefined : spellId;
    }

    /**
     * A rule on the target's health needs a living enemy targeted; one on the player's, a living player; one on the mana, a
     * living player of a class with mana.
     */
    private hasUnit(rule: ProcRule): boolean {
        if (rule.kind === "targetHealth") return this.player.hasEnemyTarget();
        if (rule.kind === "myMana" && NO_MANA_CLASSES.includes(this.player.getClassToken() ?? "")) return false;
        return !this.player.isDead();
    }

    /** Its message, if the player wants one: as hidden from the addon as the glow is. */
    private showText(spellId: number, style: Style, rule: ProcRule, percent: number): boolean {
        // The line of the addon's own glows on the health (Templar's Bulwark, Execute) comes first: it is not overwritten
        const owner = this.notice.findFadedTextOwner();
        if (owner !== undefined && owner !== TEXT_OWNER) {
            this.isTextShown = false;
            return false;
        }
        const alpha = style.isMessageOn ? this.readAlpha(rule, percent, 1) : undefined;
        if (alpha === undefined) return false;
        const choice = style.messageTextChoice ?? "typeOnly";
        const { words } = findWords(choice, style.messageText, this.locale.getText("TEXT_PROC"), this.spells.getSpellLabel(spellId));
        const text = this.styles.applyTextColor(style.messageColor ?? style.color, words);
        this.notice.showFadedText(
            text,
            alpha,
            { scale: this.settings.get("messageSize") / 100, top: this.settings.get("messageTop") },
            TEXT_OWNER,
        );
        this.isTextShown = true;
        return true;
    }

    /** Takes its line down: only its own, another service may have put its line up since. */
    private clearText(): void {
        if (!this.isTextShown) return;
        if (this.notice.findFadedTextOwner() === TEXT_OWNER) this.notice.clearFadedText();
        this.isTextShown = false;
    }

    /** The glow of this rule in its look's animation and place (its Glow on): one made for another goes out. */
    private takeGlow(key: string, style: Style): RuleGlow {
        const kind = `${style.animation}:${style.glowOn ?? "both"}`;
        const kept = this.glows.get(key);
        if (kept !== undefined && kept.kind === kind) return kept;
        kept?.glow.clear();
        const { isOnBars, extraTargets } = findGlowTargets(style.glowOn);
        const isShown = (button: ActionButton) => isOnBars && this.isBarShown(button);
        const glow = this.glowService.createButtonGlow(`healthRule:${key}:${kind}`, style.animation, isShown, extraTargets);
        const ruleGlow = { glow, kind, spellIds: [] };
        this.glows.set(key, ruleGlow);
        return ruleGlow;
    }

    private isBarShown(button: ActionButton): boolean {
        if (!this.settings.get("shouldGlowOnMacros") && this.actionBars.isMacroButton(button)) return false;
        const bar = this.barKeys.getBarKey(button);
        return bar === undefined || this.settings.get("barsThatGlow")[bar] !== false;
    }
}

// The rule sets of the proc rows with conditions only the game decides in a fight (beta): a buff's stacks, the player's
// health, mana, energy or rage, the target's health. Each such rule set draws a glow of its own when its readable conditions hold, and
// each of those conditions puts a gate on it (see hidden-gates.ts): the game shows the glow only where the hidden number
// fits. Whenever a number cannot be told, or a gate cannot be made, it stays dark: never a glow by a guess. A row a rule
// set the addon can read lit already has nothing to add; another row of the spell glows beside it. Each glows in its row's
// look, where nothing that needs to know when the glow starts (sound, repeat, glow time) can be set; one message at a time,
// where the game hides nothing of it, or one percent alone, by which it fades as the glow does.
import { Interval } from "@wowkit/core";
import {
    findButtonKeyItem,
    isOutOfItem,
    isReadable,
    readPlayerAuraStacks,
    tryCall,
    type ActionBarsService,
    type BarKeysService,
    type BuffStacks,
    type ButtonGlow,
    type CooldownViewerService,
    type GlowService,
    type HiddenAlpha,
    type NoticeService,
    type PlayerService,
    type SpellsService,
    type ValueCurvesService,
} from "@wowkit/wow";
import type { IdleService } from "../character/idle.service";
import type { AddonLocale } from "../locale/locale.interface";
import { readMessagePlace } from "../settings/message-place";
import type { AddonSettingsService, Style } from "../settings/settings.interface";
import type { StyleService } from "../settings/style.service";
import { findWords } from "../tick/message-words";
import { createWhenState, isTalentTreeOn, readWhenState } from "../tick/when-state";
import type { GlowCuesService } from "./glow-cues.service";
import { findGlowTargets } from "./glow-place";
import { applyGates, MAX_GATES, type FrameGates, type GateSpec } from "./hidden-gates";
import { findPowerName, isPowerType, PERCENT_TYPES } from "./proc-rules.interface";
import type { ProcRulesService } from "./proc-rules.service";
import { describeRowSpell, findLookRow, type LookRowGame } from "./proc-look-row";
import type { EngineCondition, EngineRow, EngineRuleSet } from "./proc-rows-engine";
import { isGameDecided, readRuleSet, type ConditionCheck } from "./proc-rows-evaluate";

/** The name this service puts its faded line up by. */
const TEXT_OWNER = "hiddenRules";
/** The message as clear as it gets: nothing its glow goes by is hidden now. */
const FULL_ALPHA = 1 as unknown as HiddenAlpha;
/** The message's curve ends this far past the percent, where it is full. */
const CURVE_RAMP = 2;
/** The classes with no mana: a condition on the mana never holds for them (the game would say 0%). */
const NO_MANA_CLASSES = ["WARRIOR", "ROGUE", "DEATHKNIGHT"];

/** A rule set's glow: the glow of its animation and place (its glowType), and its one spell in a list kept for it. */
interface RuleGlow {
    glow: ButtonGlow;
    glowType: string;
    spellIds: number[];
}

export class HiddenRulesService {
    /** Each rule set's glow, by its row, its place in the row and the sides of its gates. */
    private readonly glows = new LuaMap<string, RuleGlow>();
    private readonly litKeys = new LuaSet<string>();
    private readonly frameGates: FrameGates = new LuaMap();
    private readonly whenState = createWhenState();
    private isTextShown = false;
    /** What finding a row's look row asks (see findLookRow). */
    private readonly lookGame: LookRowGame;
    /** showRuleSet, made once for tryCall. */
    private readonly showRuleSetOnce: (this: void, row: EngineRow, index: number, rowId: number, hasText: boolean) => boolean = (
        row,
        index,
        rowId,
        hasText,
    ) => this.showRuleSet(row, index, rowId, hasText);
    /** Did the glow hasPlace asks of have a lit frame, and what notes it, made once. */
    private hasLitFrame = false;
    private readonly noteLitFrame: (this: void) => void = () => {
        this.hasLitFrame = true;
    };
    /** The spell checkSpellCondition asks of, and the check made once for readRuleSet. */
    private checkedSpell = 0;
    private readonly checkSpellCondition: ConditionCheck = (condition) => this.procRules.judgeCondition(this.checkedSpell, condition);

    constructor(
        private readonly procRules: ProcRulesService,
        private readonly glowCues: GlowCuesService,
        private readonly viewer: CooldownViewerService,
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
    ) {
        this.lookGame = { procRules, settings, spells, styles };
    }

    /** The hidden numbers change with each hit, and a gate is only true for a moment: asked again and again. */
    @Interval(200)
    updateGlows(): void {
        for (const key of this.litKeys) this.litKeys.delete(key);
        this.procRules.forgetHiddenLit();
        let hasText = false;
        if (this.isAllowed()) {
            for (const row of this.procRules.listHiddenRows()) {
                const rowId = findLookRow(row, row.spellId, this.lookGame);
                if (rowId === undefined || this.procRules.isRowLitNow(row.id)) continue;
                // An error leaves the rule set's glow unlit: it goes out below. No closure a rule set: this runs 5 times a second
                for (let index = 0; index < row.ruleSets.length; index++) {
                    const [, isTextUp] = tryCall(this.showRuleSetOnce, row, index, rowId, hasText);
                    if (isTextUp === true) hasText = true;
                }
            }
        }
        for (const [key, ruleGlow] of this.glows) if (!this.litKeys.has(key)) ruleGlow.glow.clear();
        if (!hasText) this.clearText();
    }

    private isAllowed(): boolean {
        if (!this.procRules.isOn() || !this.settings.get("isProcEnabled") || this.settings.get("isDisabled")) return false;
        return !this.idle.shouldStayIdle(false);
    }

    /** Lights the rule set's glow when its spell may glow and its readable conditions hold; returns whether it put a message up. */
    private showRuleSet(row: EngineRow, index: number, rowId: number, hasText: boolean): boolean {
        const ruleSet = row.ruleSets[index]!;
        const gated = ruleSet.conditions.filter((condition) => isGameDecided(condition));
        if (ruleSet.isOff === true || gated.length === 0 || gated.length > MAX_GATES) return false;
        const isOnBars = gated.some((condition) => condition.type !== "buffStacks");
        const spellId = this.findHoldingSpell(row.spellId, ruleSet, gated, isOnBars);
        if (spellId === undefined) return false;
        const style = this.styles.getStyle("proc", rowId);
        if (!readWhenState(this.player, this.whenState)[style.when] || !isTalentTreeOn(this.player, style.talentTree)) return false;
        const specs = this.readGates(gated);
        if (specs === undefined) return false;
        const key = `${row.id}:${index}:${specs.map((spec) => (spec.isBelow ? "<" : ">")).join("")}`;
        // A buff at its own stacks: its icon is what shows them, so it glows in every window on the screen
        const isOwnStacks = gated.some((condition) => condition.type === "buffStacks" && condition.value === row.spellId);
        const ruleGlow = this.takeGlow(key, style, isOwnStacks);
        ruleGlow.spellIds[0] = spellId;
        ruleGlow.glow.show(ruleGlow.spellIds, style.color);
        ruleGlow.glow.setAlpha(style.glowPercent / 100);
        if (!applyGates(this.frameGates, ruleGlow.glow, specs)) return false;
        this.litKeys.add(key);
        this.procRules.markHiddenLit(row.id, index);
        return !hasText && this.hasPlace(spellId, ruleGlow.glow) && this.showMessage(spellId, rowId, style, gated, specs);
    }

    /** Is the spell on a bar, or its glow lit on an icon? One on stacks may be on neither: its message would come with no glow. */
    private hasPlace(spellId: number, glow: ButtonGlow): boolean {
        if (this.actionBars.isOnBars(spellId)) return true;
        this.hasLitFrame = false;
        glow.applyToFrames(this.noteLitFrame);
        return this.hasLitFrame;
    }

    /**
     * The message of a lit rule set: whole where every number it goes by is a plain one, faded where one percent alone is
     * hidden. By hidden stacks, energy or rage, or by two hidden numbers, there is none: it would show where the glow doesn't.
     */
    private showMessage(spellId: number, rowId: number, style: Style, gated: EngineCondition[], specs: GateSpec[]): boolean {
        let hidden: EngineCondition | undefined;
        for (let index = 0; index < specs.length; index++) {
            if (specs[index]!.isOpen) continue;
            if (hidden !== undefined || !PERCENT_TYPES.includes(gated[index]!.type)) return false;
            hidden = gated[index];
        }
        return this.showText(spellId, rowId, style, hidden);
    }

    /** The spell the rule set may light, with its units there and its readable conditions holding; undefined when not. */
    private findHoldingSpell(listId: number, ruleSet: EngineRuleSet, gated: EngineCondition[], isOnBars: boolean): number | undefined {
        const spellId = this.findReadySpell(listId, isOnBars);
        if (spellId === undefined || !gated.every((condition) => this.hasUnit(condition))) return undefined;
        this.checkedSpell = spellId;
        return readRuleSet(ruleSet, this.checkSpellCondition) === true ? spellId : undefined;
    }

    /**
     * The spell the rule set may light: off its cooldown; one on a percent, energy or rage learned
     * and on a bar. One on stacks need not be on a bar: its icon in the Cooldown Manager glows too (a buff's own, Unsealed Wrath).
     */
    private findReadySpell(listId: number, isOnBars: boolean): number | undefined {
        // An item's key (a row on an item) stands for the item: on its buttons, off its own cooldown
        const itemKey = findButtonKeyItem(listId) !== undefined ? listId : undefined;
        const spellId = this.spells.resolve(listId) ?? itemKey ?? (isOnBars ? undefined : listId);
        if (spellId === undefined || (isOnBars && !this.actionBars.isOnBars(spellId))) return undefined;
        return this.glowCues.isOnCooldown(spellId) ? undefined : spellId;
    }

    /** The target's health needs a living enemy targeted; the player's, a living player; the mana, one of a class with mana. */
    private hasUnit(condition: EngineCondition): boolean {
        if (condition.type === "targetHealth") return this.player.hasEnemyTarget();
        if (condition.type === "myMana" && NO_MANA_CLASSES.includes(this.player.getClassToken() ?? "")) return false;
        // Energy or rage only while the bar shows it: a druid's rage in caster form is a 0 that means nothing
        if (isPowerType(condition.type) && !this.player.isPowerShown(findPowerName(condition.type))) return false;
        return condition.type === "buffStacks" || !this.player.isDead();
    }

    /** The gate of each condition, in their order; undefined when one shuts the glow for sure, or cannot be told. */
    private readGates(conditions: EngineCondition[]): GateSpec[] | undefined {
        const specs: GateSpec[] = [];
        for (const condition of conditions) {
            const spec =
                condition.type === "buffStacks"
                    ? this.readStacksGate(condition)
                    : isPowerType(condition.type)
                      ? this.readPowerGate(condition)
                      : this.readPercentGate(condition);
            if (spec === undefined) return undefined;
            specs.push(spec);
        }
        return specs;
    }

    /** At least the stacks (NOT: fewer): a plain number compared here, a secret one by the game. */
    private readStacksGate(condition: EngineCondition): GateSpec | undefined {
        const stacks = this.readStacks(condition.value ?? 0);
        if (stacks === undefined) return undefined;
        const threshold = math.max(1, math.floor(condition.stacks ?? 1));
        const isBelow = condition.isNot === true;
        if (!stacks.isSecret)
            return stacks.count >= threshold !== isBelow ? { threshold, isBelow, value: stacks.count, isOpen: true } : undefined;
        // A buff that is there has a stack: at 1 its aura is enough, and fewer than 1 never holds
        if (threshold <= 1) return isBelow ? undefined : { threshold, isBelow, value: threshold, isOpen: true };
        return { threshold, isBelow, value: stacks.count, isOpen: false };
    }

    /** Below the energy or rage (NOT: that or more): a plain number compared here, a secret one by the game. */
    private readPowerGate(condition: EngineCondition): GateSpec | undefined {
        const value = this.curves.readHiddenPower(findPowerName(condition.type));
        if (value === undefined) return undefined;
        const threshold = condition.value ?? 0;
        const isBelow = condition.isNot !== true;
        if (!isReadable(value)) return { threshold, isBelow, value, isOpen: false };
        return value < threshold === isBelow ? { threshold, isBelow, value, isOpen: true } : undefined;
    }

    /** At or below the percent (NOT: above it), by the hidden percent: only the game compares it. */
    private readPercentGate(condition: EngineCondition): GateSpec | undefined {
        const value =
            condition.type === "myMana"
                ? this.curves.readHiddenManaPercent()
                : this.curves.readHiddenHealthPercent(condition.type === "targetHealth" ? "target" : "player");
        if (value === undefined) return undefined;
        return { threshold: (condition.value ?? 0) + 1, isBelow: condition.isNot !== true, value, isOpen: false };
    }

    /**
     * The buff's stacks: by its aura, as the game hands it (in a fight its number may be secret, or the aura not handed at
     * all); else by its icon in the Cooldown Manager. Out of a fight no aura and no icon is no buff; in one, nobody can tell.
     */
    private readStacks(buffId: number): BuffStacks | undefined {
        const fromAura = readPlayerAuraStacks(buffId);
        if (fromAura !== undefined) return fromAura;
        const name = this.spells.getSpellName(buffId);
        const fromIcon = name !== undefined ? this.viewer.readBuffStacks(name) : undefined;
        if (fromIcon !== undefined) return fromIcon;
        return this.player.isInCombat() ? undefined : { count: 0, isSecret: false };
    }

    /**
     * Its message, if the player wants one: faded by the percent through a curve, as hidden from the addon as the glow is; whole
     * with no percent.
     */
    private showText(spellId: number, rowId: number, style: Style, percent: EngineCondition | undefined): boolean {
        // A line another service put up (the old engine's glows on the health) is not overwritten
        const owner = this.notice.findFadedTextOwner();
        if (owner !== undefined && owner !== TEXT_OWNER) return false;
        if (!style.isMessageOn) return false;
        const alpha = percent !== undefined ? this.findPercentAlpha(percent) : FULL_ALPHA;
        if (alpha === undefined) return false;
        const choice = this.styles.getMessageTextChoice("proc", rowId);
        const { words } = findWords(choice, style.messageText, this.locale.getText("TEXT_PROC"), describeRowSpell(this.spells, spellId));
        const text = this.styles.applyTextColor(style.messageColor ?? style.color, words);
        this.notice.showFadedText(text, alpha, readMessagePlace(this.settings), TEXT_OWNER);
        this.isTextShown = true;
        return true;
    }

    /** The fade of a message by a hidden percent; undefined when the client cannot do it. */
    private findPercentAlpha(percent: EngineCondition): HiddenAlpha | undefined {
        const side = percent.isNot === true ? "above" : "below";
        // Its gate opens above the percent, from the next whole one (see readPercentGate): the message is full there too
        const at = (percent.value ?? 0) + (percent.isNot === true ? 1 : CURVE_RAMP);
        if (percent.type === "myMana") return this.curves.getManaAlpha(at, side);
        return this.curves.getHealthAlpha(percent.type === "targetHealth" ? "target" : "player", at, side);
    }

    /** Takes its line down: only its own, another service may have put its line up since. */
    private clearText(): void {
        if (!this.isTextShown) return;
        if (this.notice.findFadedTextOwner() === TEXT_OWNER) this.notice.clearFadedText();
        this.isTextShown = false;
    }

    /**
     * The glow of this rule set in its look's animation and place (its Glow on): one made for another goes out. With
     * `isOnEveryIcon`, Both takes the icons of the windows not set to glow too.
     */
    private takeGlow(key: string, style: Style, isOnEveryIcon: boolean): RuleGlow {
        const glowType = `${style.animation}:${style.glowOn ?? "both"}${isOnEveryIcon ? ":everyIcon" : ""}`;
        const kept = this.glows.get(key);
        if (kept !== undefined && kept.glowType === glowType) return kept;
        kept?.glow.clear();
        const { isOnBars, extraTargets } = findGlowTargets(style.glowOn);
        const isShown = (button: ActionButton) => isOnBars && this.isBarShown(button);
        const icons = extraTargets !== false && isOnEveryIcon ? "allIcons" : extraTargets;
        const glow = this.glowService.createButtonGlow(`hiddenRule:${key}:${glowType}`, style.animation, isShown, icons);
        const ruleGlow = { glow, glowType, spellIds: [] };
        this.glows.set(key, ruleGlow);
        return ruleGlow;
    }

    private isBarShown(button: ActionButton): boolean {
        if (!this.settings.get("shouldGlowOnMacros") && this.actionBars.isMacroButton(button)) return false;
        // An item none of which is left in the bags glows nowhere
        if (isOutOfItem(this.actionBars, button)) return false;
        const bar = this.barKeys.getBarKey(button);
        return bar === undefined || this.settings.get("barsThatGlow")[bar] !== false;
    }
}

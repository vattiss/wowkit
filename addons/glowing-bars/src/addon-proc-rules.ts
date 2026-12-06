// Putting the addon together, the stage of the proc rules (see addon.ts): a file of its own, as addon.ts is full.
import type { Addon } from "@wowkit/core";
import type { CooldownViewerService } from "@wowkit/wow";
import type { Texts } from "./addon";
import type { Game } from "./game-services";
import { ProcRulesService } from "./glows/proc-rules.service";
import { HiddenRulesService } from "./glows/hidden-rules.service";
import { DebuffGatesService } from "./reminders/debuff-gates.service";
import type { DebuffReminderService } from "./reminders/debuff-reminder.service";
import { LowHealthRowsService } from "./glows/low-health-rows.service";
import type { GlowCuesService } from "./glows/glow-cues.service";
import type { StanceProcsService } from "./glows/stance-procs.service";
import type { BuffStateService } from "./character/buff-state.service";
import type { CooldownTrackerService } from "./glows/cooldown-tracker.service";
import { ProcsSwitch } from "./options/procs-switch";
import { TabSwitches } from "./options/tab-switches";
import type { BetaTabs } from "./options/style-table.service";
import { DebuffsSwitch } from "./options/debuffs-switch";
import { ProcRowsGear } from "./options/proc-rows-gear";
import { ProcRowWindow } from "./options/proc-row-window";
import { ProcRowsEdits } from "./glows/proc-rows-edits";
import { ProcAdd } from "./options/proc-add";
import { ProcsNotices } from "./options/procs-notices";
import { ProcGlowTooltipService } from "./options/proc-glow-tooltip.service";
import { ProcRulesLogService } from "./options/proc-rules-log.service";
import type { StyleEditsService } from "./options/style-edits.service";

/** The engine of the proc rules (beta), and the looks of their named rows while it is on. */
export function makeProcRules(
    addon: Addon,
    game: Game,
    texts: Texts,
    stanceProcs: StanceProcsService,
    buffState: BuffStateService,
    tracker: CooldownTrackerService,
): ProcRulesService {
    const { spells, player, units, spellDetails, cooldownViewer, auras } = game;
    const procRules = addon.register(
        new ProcRulesService(texts.settings, spells, player, units, spellDetails, stanceProcs, cooldownViewer, auras, buffState, tracker),
    );
    texts.styles.useProcLooks((lookRow) => (procRules.isOn() ? procRules.findLookSpell(lookRow) : undefined));
    return procRules;
}

/**
 * The parts of the beta features in the table: the switch over the Procs tab, the gear of a proc row and its window, the
 * add row's proc rows, the switch over the Debuffs tab; and why a proc glows (its tooltip, the Log).
 */
export function makeProcRulesTab(
    addon: Addon,
    game: Game,
    texts: Texts,
    procRules: ProcRulesService,
    styleEdits: StyleEditsService,
): BetaTabs {
    const { locale, settings, messages, styles } = texts;
    const edits = new ProcRowsEdits(settings, procRules, styles, game.spells);
    const noteGame = { locale, spells: game.spells, viewer: game.cooldownViewer, settings };
    const editorGame = { locale, spells: game.spells, player: game.player, viewer: game.cooldownViewer, cooldowns: game.cooldowns };
    const window = new ProcRowWindow(locale, edits, messages, noteGame, editorGame);
    const rulesGear = new ProcRowsGear(locale, game.spells, procRules, window);
    styleEdits.useProcAdd(new ProcAdd(locale, game.spells, procRules, edits, window));
    addon.register(new ProcGlowTooltipService(game.tooltips, procRules, game.spells, locale));
    addon.register(new ProcRulesLogService(procRules, game.player, game.spells, messages, locale));
    const notices = new ProcsNotices(locale, settings, procRules, edits, game.spells, game.player);
    const switches = new TabSwitches(new ProcsSwitch(locale, settings, procRules), new DebuffsSwitch(locale, settings), notices);
    return { switches, rulesGear };
}

/**
 * The rule sets only the game can light in a fight (the health, the mana, a buff's stacks), let through by it; the parts of
 * the glows of the low health.
 */
export function makeHealthRules(
    addon: Addon,
    procRules: ProcRulesService,
    glowCues: GlowCuesService,
    glowParts: Readonly<ConstructorParameters<typeof HiddenRulesService> extends [unknown, unknown, unknown, ...infer Rest] ? Rest : never>,
    viewer: CooldownViewerService,
    debuffs: DebuffReminderService,
): void {
    addon.register(new HiddenRulesService(procRules, glowCues, viewer, ...glowParts));
    const [player, spells, actionBars, glow, , , styles, settings, , idle, barKeys] = glowParts;
    // The debuffs short of their stacks in a fight, let through by the game alike
    addon.register(new DebuffGatesService(debuffs, player, spells, actionBars, glow, viewer, styles, settings, idle, barKeys));
    // The look and switch of a defensive at low health, moved to its own row once
    addon.register(new LowHealthRowsService(settings, styles));
}

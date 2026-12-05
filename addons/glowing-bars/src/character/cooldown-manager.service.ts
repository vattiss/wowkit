// In a fight the game hides the player's buffs; Blizzard's Cooldown Manager still knows them. How far the addon may use it is
// the player's choice: add what it needs, only read what is there, or leave it alone. On the first login the choice is made
// to change nothing for a player who already uses the manager.
import { OnEvent, OnGameEvent, type OnLogin, type OnLogout } from "@wowkit/core";
import {
    COOLDOWN_WINDOWS,
    type ButtonRegistryService,
    type ClockService,
    type CooldownViewerService,
    type CooldownWindow,
    type GlowService,
    type PlayerService,
    type SpellsService,
} from "@wowkit/wow";
import type { AddedSpellsService } from "../glows/added-spells.service";
import { applyWaitingSwitch } from "./cooldown-switch";
import type { GlowCuesService } from "../glows/glow-cues.service";
import type { ClassBuffsService } from "../reminders/class-buffs.service";
import type { SealReminderService } from "../reminders/seal-reminder.service";
import type { TrackingReminderService } from "../reminders/tracking-reminder.service";
import { WINDOW_ICONS_SETTINGS } from "../settings/settings.constants";
import type { AddonSettingsService } from "../settings/settings.interface";

/** After login or a new spec Blizzard is still loading its layouts. */
const TRACK_DELAY = 5;
/** How often the windows kept out of sight are looked after. */
const HIDE_CHECK_SECONDS = 1;

export class CooldownManagerService implements OnLogin, OnLogout {
    private isTrackingDue = false;
    /** The windows that glow and those kept out of sight, as last worked out; undefined: to work out again. */
    private glowWindows: CooldownWindow[] | undefined;
    private hiddenWindows: CooldownWindow[] | undefined;
    private wasRunByOther = false;
    /** More buffs to track, from elsewhere (the buffs of the player's proc rules). */
    private listExtraBuffs: (this: void) => number[] = () => [];
    private isGlowOnIconsAlone: (this: void, spellId: number) => boolean = () => false;

    constructor(
        private readonly viewer: CooldownViewerService,
        private readonly player: PlayerService,
        private readonly settings: AddonSettingsService,
        private readonly spells: SpellsService,
        private readonly clock: ClockService,
        private readonly classBuffs: ClassBuffsService,
        private readonly addedSpells: AddedSpellsService,
        private readonly seals: SealReminderService,
        private readonly trackings: TrackingReminderService,
        private readonly glowCues: GlowCuesService,
        private readonly glow: GlowService,
        private readonly buttons: ButtonRegistryService,
    ) {}

    /** Does the spell's look put its glow on the icons alone (its Glow on)? Then any window on the screen will do. */
    useIconsAlone(isGlowOnIconsAlone: (this: void, spellId: number) => boolean): void {
        this.isGlowOnIconsAlone = isGlowOnIconsAlone;
    }

    /** More buffs for the manager to track, asked for each time it is set up. */
    useExtraBuffs(listExtraBuffs: (this: void) => number[]): void {
        this.listExtraBuffs = listExtraBuffs;
    }

    onLogin(): void {
        this.chooseDefaults();
        this.buttons.useOtherPlaces((spellId) => this.hasGlowIcon(spellId));
        this.glow.useExtraTargets(
            (spellId, isOnAllIcons) => this.listGlowIcons(spellId, isOnAllIcons),
            () => {
                const windows = this.listGlowWindows();
                return windows.length > 0 ? this.viewer.getIconsKey(windows) : "";
            },
        );
        this.applyAccess();
        this.ensureIconsHidden();
        this.waitToTrackBuffs();
    }

    /** Any reload, a logout or quitting the game: the moment to turn the manager on or off (see cooldown-switch). */
    onLogout(): void {
        applyWaitingSwitch(this.settings, this.viewer);
    }

    /**
     * The windows that glow. The icons must be on the screen: a glow on a hidden one would float over nothing. Kept until a
     * setting changes: it is asked for on every tick.
     */
    private listGlowWindows(): CooldownWindow[] {
        this.checkWindowsKept();
        if (this.glowWindows !== undefined) return this.glowWindows;
        const barsThatGlow = this.settings.get("barsThatGlow");
        const hidden = this.listHiddenWindows();
        this.glowWindows =
            this.settings.get("cooldownManagerAccess") === "off"
                ? []
                : COOLDOWN_WINDOWS.filter((window) => barsThatGlow[window] !== false && !hidden.includes(window));
        return this.glowWindows;
    }

    /**
     * The windows a glow on the icons alone goes on (its row's Glow on): every one on the screen, whatever its switch, but one
     * kept out of sight; none while the addon leaves the manager alone.
     */
    private listShownWindows(): CooldownWindow[] {
        if (this.settings.get("cooldownManagerAccess") === "off") return [];
        const hidden = this.listHiddenWindows();
        return COOLDOWN_WINDOWS.filter((window) => !hidden.includes(window));
    }

    /** The windows worked out are kept while the settings, and whether another addon runs the manager, stay the same. */
    private checkWindowsKept(): void {
        const isRunByOther = this.viewer.isRunByOtherAddon();
        if (isRunByOther === this.wasRunByOther) return;
        this.wasRunByOther = isRunByOther;
        this.clearKeptWindows();
    }

    @OnEvent("setting.changed")
    clearKeptWindows(): void {
        this.glowWindows = undefined;
        this.hiddenWindows = undefined;
    }

    /**
     * A spell only in the Cooldown Manager can be reminded of too: the icon is where the player looks. In a window that
     * glows; or in any on the screen, for a spell whose look glows on the icons alone.
     */
    private hasGlowIcon(spellId: number): boolean {
        const name = this.spells.getSpellName(spellId);
        if (name === undefined) return false;
        const windows = this.listGlowWindows();
        if (windows.length > 0 && this.viewer.hasDrawnIcon(name, windows)) return true;
        if (!this.isGlowOnIconsAlone(spellId)) return false;
        const shown = this.listShownWindows();
        return shown.length > 0 && this.viewer.hasDrawnIcon(name, shown);
    }

    private listGlowIcons(spellId: number, isOnAllIcons: boolean): ActionButton[] {
        const windows = isOnAllIcons ? this.listShownWindows() : this.listGlowWindows();
        const name = windows.length > 0 ? this.spells.getSpellName(spellId) : undefined;
        return name !== undefined ? this.viewer.findIconsOf(name, windows) : [];
    }

    /**
     * Once for each character. A manager the player or another addon already has on keeps its windows. The game can have it on
     * for a character nobody has played yet, so one the addon has never seen still gets what it needs put on display.
     */
    private chooseDefaults(): void {
        if (this.settings.get("isCooldownManagerSetUp")) return;
        this.settings.change("isCooldownManagerSetUp", true);
        if (!this.viewer.isRunByOtherAddon() && !this.viewer.isTurnedOn()) return;
        const isNewCharacter = !this.settings.get("isWelcomeDone");
        this.settings.change("cooldownManagerAccess", isNewCharacter ? "full" : "readOnly");
        for (const window of COOLDOWN_WINDOWS) this.settings.change(WINDOW_ICONS_SETTINGS[window], "show");
    }

    private applyAccess(): void {
        const isOff = this.settings.get("cooldownManagerAccess") === "off";
        const isRunByOther = this.viewer.isRunByOtherAddon();
        this.viewer.useIcons(!isOff);
        // Turning the manager on or off waits for the next reload (see cooldown-switch)
        const hidden = this.listHiddenWindows();
        this.viewer.hideIcons(hidden);
        if (!isRunByOther) this.viewer.showIcons(COOLDOWN_WINDOWS.filter((window) => !hidden.includes(window)));
    }

    /** The windows the addon keeps out of sight; kept as the glowing ones are. */
    private listHiddenWindows(): CooldownWindow[] {
        this.checkWindowsKept();
        if (this.hiddenWindows !== undefined) return this.hiddenWindows;
        this.hiddenWindows =
            this.wasRunByOther || this.settings.get("cooldownManagerAccess") === "off"
                ? []
                : COOLDOWN_WINDOWS.filter((window) => this.settings.get(WINDOW_ICONS_SETTINGS[window]) === "hide");
        return this.hiddenWindows;
    }

    /** Edit Mode gives a window its opacity back whenever it applies its settings, and not every time is announced by an event. */
    private ensureIconsHidden(): void {
        if (!this.player.isInCombat()) this.viewer.hideIcons(this.listHiddenWindows());
        this.clock.runAfter(HIDE_CHECK_SECONDS, () => this.ensureIconsHidden());
    }

    /** The game can show them again with a new layout; a fight is when new icons would be seen. */
    @OnGameEvent("EDIT_MODE_LAYOUTS_UPDATED", "PLAYER_ENTERING_WORLD", "PLAYER_REGEN_DISABLED")
    hideIcons(): void {
        this.viewer.hideIcons(this.listHiddenWindows());
    }

    @OnEvent("setting.changed")
    applyChoice(key: string): void {
        // The windows kept are worked out again first, whichever handler of the change runs first
        this.clearKeptWindows();
        // A rule set asking for another buff: the manager tracks it from the next peace
        if (key === "procRows" || key === "shouldUseProcRules") return this.waitToTrackBuffs();
        if (key !== "cooldownManagerAccess" && !COOLDOWN_WINDOWS.some((window) => WINDOW_ICONS_SETTINGS[window] === key)) return;
        this.applyAccess();
        if (this.settings.get("cooldownManagerAccess") === "full") this.waitToTrackBuffs();
    }

    /** Blizzard keeps a layout for each spec, and what the addon wrote can be overwritten: asked again at each login. */
    @OnGameEvent("ACTIVE_PLAYER_SPECIALIZATION_CHANGED")
    waitToTrackBuffs(): void {
        this.isTrackingDue = true;
        this.clock.runAfter(TRACK_DELAY, () => this.trackBuffs());
    }

    /** In peace: a fight or layouts still loading put it off until the end of the next fight. */
    @OnGameEvent("PLAYER_REGEN_ENABLED")
    trackBuffs(): void {
        if (!this.isTrackingDue || this.player.isInCombat()) return;
        if (this.settings.get("cooldownManagerAccess") !== "full") {
            this.isTrackingDue = false;
            return;
        }
        if (this.viewer.trackBuffs(this.listWantedNames())) this.isTrackingDue = false;
    }

    /** The buffs of the table of this class, by name: every rank goes by one. */
    private listWantedNames(): string[] {
        const ids = [
            ...this.seals.listSeals(),
            ...this.trackings.listTrackings(),
            ...this.addedSpells.listAdded("missingBuff"),
            ...this.glowCues.listBuiltInIds("proc"),
            ...this.glowCues.listCueIds("readyCooldown"),
            ...this.glowCues.listCueIds("utilityCooldown"),
            ...this.glowCues.listProcAuras(),
            ...this.listExtraBuffs(),
        ];
        for (const classBuff of this.classBuffs.getClassBuffs()) ids.push(classBuff.id, ...(classBuff.categoryMembers ?? []));
        const names = new LuaSet<string>();
        for (const id of ids) {
            const name = this.spells.getSpellName(this.addedSpells.getEffectiveId(id));
            if (name !== undefined && name !== "") names.add(name);
        }
        const list: string[] = [];
        for (const name of names) list.push(name);
        return list;
    }
}

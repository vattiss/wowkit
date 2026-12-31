// The addon's settings window: the settings that are not about one type or one spell. What is on and off,
// and how each type and spell looks, is the table's (/gb); its button is at the top.

import type { AddonLocale } from "../locale/locale.interface";
import type { TextKey } from "../locale/texts.constants";
import type { ClassBuffsService } from "../reminders/class-buffs.service";
import type { AddonSettingsService, AddonSettings } from "../settings/settings.interface";
import type { ControlsService, OptionsPage, WidgetsService, OptionsTab, OptionsTexts, OptionsWindow } from "@wowkit/ui";
import type { BarsSection } from "./bars.section";
import type { CooldownManagerSection } from "./cooldown-manager.section";
import type { AnimationSection } from "./animation.section";
import type { StyleTableService } from "./style-table.service";
import type { WelcomeService } from "./welcome.service";
import type { WhatsNewService } from "./whats-new.service";
import type { ReminderControlsService } from "./reminder-controls.service";
import type { WeaponSection } from "./weapon.section";
import { buildWelcomeTab } from "./welcome-tab";
import type { ProfilesWindowService } from "./profiles-window.service";
import { FAQS } from "./faq.generated";
import { BASIC_WINDOW_WIDTH, WINDOW_HEIGHT } from "./style-table.constants";
import { findUpdateMs, UPDATE_RATES, UPDATE_STEP_MS } from "../settings/update-rate.constants";
import { MESSAGE_SLIDERS } from "../settings/message-place";
import { changeMinimapButtonShown, MINIMAP_ICON_KEY } from "../settings/view-settings";

/** How the messages come and go. */
const MESSAGE_SWITCHES = [
    ["isMessageZoomInOn", "OPT_MESSAGE_ZOOM_IN", "TIP_MESSAGE_ZOOM_IN"],
    ["isMessageZoomOutOn", "OPT_MESSAGE_ZOOM_OUT", "TIP_MESSAGE_ZOOM_OUT"],
    ["isMessageFadePulseOn", "OPT_MESSAGE_FADE_PULSE", "TIP_MESSAGE_FADE_PULSE"],
    ["isMessageSizePulseOn", "OPT_MESSAGE_SIZE_PULSE", "TIP_MESSAGE_SIZE_PULSE"],
] as const;

/** The notes of the versions fill the What's New tab, above its footer. */
const NOTES_WIDTH = BASIC_WINDOW_WIDTH - 88;
const NOTES_HEIGHT = WINDOW_HEIGHT - 132;

/** Where a player reports a problem. */
const ISSUES_URL = "https://github.com/vattiss/wowkit/issues";
/** The invite to the Discord server of the addon's players. */
const DISCORD_URL = "https://discord.gg/knxvhkrzsG";

export class RemindersPage implements OptionsPage {
    constructor(
        private readonly locale: AddonLocale,
        private readonly classBuffs: ClassBuffsService,
        private readonly settings: AddonSettingsService,
        private readonly controls: ControlsService<AddonSettings>,
        private readonly reminderControls: ReminderControlsService,
        private readonly weaponSection: WeaponSection,
        private readonly cooldownManagerSection: CooldownManagerSection,
        private readonly widgets: WidgetsService,
        private readonly table: StyleTableService,
        private readonly barsSection: BarsSection,
        private readonly animationSection: AnimationSection,
        private readonly whatsNew: WhatsNewService,
        private readonly welcome: WelcomeService,
        private readonly profiles: ProfilesWindowService,
    ) {}

    getTexts(): OptionsTexts {
        return {
            title: this.locale.getText("TITLE"),
            open: this.locale.getText("BTN_OPEN_SETTINGS"),
            openTip: this.locale.getText("TIP_OPEN_SETTINGS"),
            defaults: this.locale.getText("BTN_DEFAULTS"),
            defaultsQuestion: this.locale.getText("MSG_DEFAULTS_QUESTION"),
            reset: this.locale.getText("BTN_RESET"),
            cancel: this.locale.getText("BTN_CANCEL"),
            inCombat: this.locale.getText("MSG_NOT_IN_COMBAT"),
            closedForCombat: this.locale.getText("MSG_CLOSED_FOR_COMBAT"),
            size: { width: BASIC_WINDOW_WIDTH, height: WINDOW_HEIGHT },
        };
    }

    buildPage(window: OptionsWindow): void {
        window.addTopButton(this.locale.getText("BTN_OPEN_TABLE"), () => this.table.toggle());
        window.addTopLeftButton(this.locale.getText("BTN_PROFILES"), () => this.profiles.open());
        const welcomeTab = window.addTab(this.locale.getText("TAB_WELCOME"), false);
        buildWelcomeTab(welcomeTab, {
            locale: this.locale,
            settings: this.settings,
            controls: this.controls,
            widgets: this.widgets,
            welcome: this.welcome,
            manager: this.cooldownManagerSection,
        });
        this.welcome.useTab(welcomeTab, () => window.open(welcomeTab));
        const newsTab = window.addTab(this.locale.getText("TAB_WHATS_NEW"), false);
        this.addWhatsNewTab(newsTab);
        this.whatsNew.useTab(newsTab, () => window.open(newsTab));
        this.addGeneralTab(window.addTab(this.locale.getText("TAB_GENERAL")));
        this.addRemindersTab(window.addTab(this.locale.getText("TAB_REMINDERS")));
        this.cooldownManagerSection.addCooldownManagerSection(window.addTab(this.locale.getText("HDR_COOLDOWN_MANAGER")));
        const barsTab = window.addTab(this.locale.getText("TAB_BARS"));
        this.barsSection.addBarsSection(barsTab);
        this.barsSection.addFadedSection(barsTab);
        this.addMessages(window.addTab(this.locale.getText("HDR_MESSAGES")));
        this.addHelpTab(window.addTab(this.locale.getText("TAB_HELP"), false));
    }

    private addGeneralTab(tab: OptionsTab): void {
        this.controls.addSwitchCheckbox(
            tab,
            "showTooltipIds",
            this.locale.getText("OPT_TOOLTIP_IDS"),
            this.locale.getText("TIP_TOOLTIP_IDS"),
        );
        this.controls
            .addSwitchCheckbox(
                tab,
                "showTooltipIdsWithTable",
                this.locale.getText("OPT_TOOLTIP_IDS_WITH_TABLE"),
                this.locale.getText("TIP_TOOLTIP_IDS_WITH_TABLE"),
            )
            .enableWhen(() => !this.settings.get("showTooltipIds"))
            .setIndented();
        this.controls.addCheckbox(
            tab,
            "isMinimapButtonShown",
            this.locale.getText("OPT_MINIMAP_BUTTON"),
            this.locale.getText("TIP_MINIMAP_BUTTON"),
            true,
            () => this.settings.get(MINIMAP_ICON_KEY)?.hide !== true,
            (isChecked) => changeMinimapButtonShown(this.settings, isChecked),
        );
        this.animationSection.addAnimationSection(tab);
        this.reminderControls.addHeader(tab, "HDR_CHARACTER");
        this.controls.addCheckbox(
            tab,
            "isDisabled",
            this.locale.getText("OPT_DISABLE"),
            this.locale.getText("TIP_DISABLE"),
            false,
            () => this.settings.get("isDisabled"),
            (isChecked) => this.settings.change("isDisabled", isChecked),
        );
        this.reminderControls.addSwitch(tab, "shouldStayQuietInTowns", "OPT_STAY_QUIET_IN_TOWNS", "TIP_STAY_QUIET_IN_TOWNS");
        this.reminderControls.addSwitch(tab, "shouldStayQuietWhenMounted", "OPT_STAY_QUIET_MOUNTED", "TIP_STAY_QUIET_MOUNTED");
        this.reminderControls.addSwitch(tab, "shouldStayQuietOnTaxi", "OPT_STAY_QUIET_TAXI", "TIP_STAY_QUIET_TAXI");
        this.reminderControls.addSwitch(tab, "shouldStayQuietWhenDead", "OPT_STAY_QUIET_DEAD", "TIP_STAY_QUIET_DEAD");
        this.reminderControls.addSwitch(tab, "isAfkRainbowOn", "OPT_AFK_RAINBOW", "TIP_AFK_RAINBOW");
        this.reminderControls.addSwitch(tab, "shouldGlowOnMacros", "OPT_GLOW_ON_MACROS", "TIP_GLOW_ON_MACROS");
        this.reminderControls
            .addSwitch(tab, "shouldGlowOnEveryMacroSpell", "OPT_GLOW_EVERY_MACRO_SPELL", "TIP_GLOW_EVERY_MACRO_SPELL")
            .enableWhen(() => this.settings.get("shouldGlowOnMacros"))
            .setIndented();
        this.reminderControls.addSwitch(tab, "shouldShowGreeting", "OPT_SHOW_GREETING", "TIP_SHOW_GREETING");
        this.addPerformanceSection(tab);
        this.addAccountSection(tab);
    }

    /** How often the reminders are updated, in a fight and out of it: a change works at once. */
    private addPerformanceSection(tab: OptionsTab): void {
        this.reminderControls.addHeader(tab, "HDR_PERFORMANCE");
        const sliders: [key: keyof typeof UPDATE_RATES, label: TextKey][] = [
            ["inCombatUpdateMs", "OPT_UPDATE_IN_COMBAT"],
            ["outOfCombatUpdateMs", "OPT_UPDATE_OUT_OF_COMBAT"],
        ];
        for (const [key, label] of sliders) {
            const rate = UPDATE_RATES[key];
            this.controls.addSlider(
                tab,
                key,
                this.locale.getText(label),
                this.locale.getText("TIP_UPDATE_RATE"),
                { min: rate.min, max: rate.max, step: UPDATE_STEP_MS, defaultValue: rate.defaultValue },
                (value) => string.format(this.locale.getText("UPDATE_RATE_VALUE"), findUpdateMs(value, rate) / 1000),
                () => this.settings.get(key),
                (value) => this.settings.change(key, findUpdateMs(value, rate)),
            );
        }
    }

    /** The choices for the whole account: the windows that open by themselves. The tab's Defaults, a character's, leaves them alone. */
    private addAccountSection(tab: OptionsTab): void {
        this.reminderControls.addHeader(tab, "HDR_ALL_CHARACTERS");
        this.controls.addCheckbox(
            tab,
            "accountShowWhatsNew",
            this.locale.getText("OPT_SHOW_WHATS_NEW"),
            this.locale.getText("TIP_SHOW_WHATS_NEW"),
            undefined,
            () => this.whatsNew.isWhatsNewShown(),
            (isChecked) => this.whatsNew.setWhatsNewShown(isChecked),
        );
        this.controls.addCheckbox(
            tab,
            "accountShowWelcome",
            this.locale.getText("OPT_SHOW_WELCOME"),
            this.locale.getText("TIP_SHOW_WELCOME"),
            undefined,
            () => this.whatsNew.isWelcomeShown(),
            (isChecked) => this.whatsNew.setWelcomeShown(isChecked),
        );
    }

    private addRemindersTab(tab: OptionsTab): void {
        this.reminderControls.addHeader(tab, "HDR_BUFFS");
        // The party members: a part of the buff reminder that is not one buff
        if (this.classBuffs.getClassBuffs().some((classBuff) => classBuff.party !== undefined)) {
            // Each switch with the number of members its group versions wait for, under it
            const hasGroupVersion = this.classBuffs.getClassBuffs().some((classBuff) => classBuff.party?.groupIds !== undefined);
            this.reminderControls.addSwitch(tab, "showPartyBuffs", "OPT_PARTY_BUFFS", "TIP_PARTY_BUFFS");
            if (hasGroupVersion) this.reminderControls.addGroupMin(tab, "partyGroupFrom", "TIP_PARTY_GROUP_MIN", "showPartyBuffs");
            this.reminderControls.addMessageSwitch(tab, "showPartyBuffMessage", "showPartyBuffs");
            this.reminderControls.addSwitch(tab, "showRaidBuffs", "OPT_RAID_BUFFS", "TIP_RAID_BUFFS");
            if (hasGroupVersion) this.reminderControls.addGroupMin(tab, "raidGroupFrom", "TIP_RAID_GROUP_MIN", "showRaidBuffs");
            this.reminderControls.addMessageSwitch(tab, "showRaidBuffMessage", "showRaidBuffs");
        }
        this.reminderControls.addRankNoteSwitch(tab, "shouldNoteOwnOlderRankBuffs", "OPT_NOTE_OWN_OLDER_RANK", "TIP_NOTE_OWN_OLDER_RANK");
        this.reminderControls.addRankNoteSwitch(
            tab,
            "shouldNoteOthersOlderRankBuffs",
            "OPT_NOTE_OTHERS_OLDER_RANK",
            "TIP_NOTE_OTHERS_OLDER_RANK",
        );
        this.reminderControls.addSwitch(tab, "shouldNoteHiddenBuffs", "OPT_NOTE_HIDDEN_BUFFS", "TIP_NOTE_HIDDEN_BUFFS");
        this.weaponSection.addWeaponSection(tab);
    }

    /** How the messages at the top of the screen come: their words and colors are the table's. */
    private addMessages(tab: OptionsTab): void {
        this.reminderControls.addHeader(tab, "HDR_MESSAGES");
        this.controls.addSlider(
            tab,
            "messageSize",
            this.locale.getText("OPT_MESSAGE_SIZE"),
            this.locale.getText("TIP_MESSAGE_SIZE"),
            MESSAGE_SLIDERS.messageSize,
            (value) => string.format("%d%%", value),
            () => this.settings.get("messageSize"),
            (value) => this.settings.change("messageSize", value),
        );
        this.controls.addSlider(
            tab,
            "messageTop",
            this.locale.getText("OPT_MESSAGE_TOP"),
            this.locale.getText("TIP_MESSAGE_TOP"),
            MESSAGE_SLIDERS.messageTop,
            (value) => string.format("%d", value),
            () => this.settings.get("messageTop"),
            (value) => this.settings.change("messageTop", value),
        );
        this.controls.addSlider(
            tab,
            "messageX",
            this.locale.getText("OPT_MESSAGE_X"),
            this.locale.getText("TIP_MESSAGE_X"),
            MESSAGE_SLIDERS.messageX,
            (value) => string.format("%d", value),
            () => this.settings.get("messageX"),
            (value) => this.settings.change("messageX", value),
        );
        for (const [key, label, tip] of MESSAGE_SWITCHES) {
            this.controls.addSwitchCheckbox(tab, key, this.locale.getText(label), this.locale.getText(tip));
        }
        this.controls.addSlider(
            tab,
            "messagePulseSpeed",
            this.locale.getText("OPT_MESSAGE_PULSE_SPEED"),
            this.locale.getText("TIP_MESSAGE_PULSE_SPEED"),
            MESSAGE_SLIDERS.messagePulseSpeed,
            (value) => string.format("%d%%", value),
            () => this.settings.get("messagePulseSpeed"),
            (value) => this.settings.change("messagePulseSpeed", value),
        );
        this.controls.addSwitchCheckbox(
            tab,
            "isOneLinePerType",
            this.locale.getText("OPT_ONE_LINE_PER_TYPE"),
            this.locale.getText("TIP_ONE_LINE_PER_TYPE"),
        );
    }

    /** How to report a problem so it is fixed soon, and where; and the Discord server, to talk about the addon. */
    private addHelpTab(tab: OptionsTab): void {
        tab.addHeader(this.locale.getText("HDR_HELP"));
        tab.addText(() => this.locale.getText("HELP_TEXT"));
        this.widgets.addLinkButton(tab, this.locale.getText("INFO_ISSUES"), ISSUES_URL);
        tab.addText(() => this.locale.getText("HELP_CURSEFORGE"), "GameFontNormalSmall");
        tab.addHeader(this.locale.getText("HDR_DISCORD"));
        tab.addText(() => this.locale.getText("HELP_DISCORD"));
        this.widgets.addLinkButton(tab, this.locale.getText("INFO_DISCORD"), DISCORD_URL);
        tab.addHeader(this.locale.getText("HDR_FAQ"));
        // English only, from faq.md
        for (const faq of FAQS) {
            tab.addText(() => faq.question, "GameFontNormal");
            tab.addText(() => faq.answer, "GameFontHighlightSmall");
        }
    }

    /** Whether the tab opens by itself after an update, and the notes of every version. */
    private addWhatsNewTab(tab: OptionsTab): void {
        this.controls.addFooterCheckbox(
            tab,
            "showWhatsNew",
            this.locale.getText("OPT_SHOW_WHATS_NEW"),
            () => this.whatsNew.isWhatsNewShown(),
            (isChecked) => this.whatsNew.setWhatsNewShown(isChecked),
        );
        this.whatsNew.addNotes(tab, NOTES_WIDTH, NOTES_HEIGHT);
    }
}

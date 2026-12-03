// The Profiles window (issue #76), opened by the button at the top left of the settings: each character
// has a profile of its own, which can take another's settings or the defaults. A copy or a reset takes effect from the next
// load of the interface, as the settings are read then: each asks first, then offers the reload, which a Reload row of its
// own keeps offering.
import { OnGameEvent } from "@wowkit/core";
import { connectChoiceMenu, type MessagesService, OptionsWindow, type OptionsTab } from "@wowkit/ui";
import type { AddonLocale } from "../locale/locale.interface";
import type { TextKey } from "../locale/texts.constants";
import type { AddonSettingsService } from "../settings/settings.interface";
import { BASIC_WINDOW_WIDTH, WINDOW_HEIGHT } from "./style-table.constants";
import { COMMAND } from "./table-command";
import { ProfileShareRows, type ShareRowsHost } from "./profile-share-rows";
import { ProfileNameRows } from "./profile-name-rows";
import { ProfileShare } from "../settings/profile-share";

const BUTTON_WIDTH = 80;
/** Where the controls of a row start, as the settings window's do. */
const CONTROL_LEFT = 340;
/** The start of each control's name, so the window's controls are found by it. */
const VARIABLE_PREFIX = "GlowingBars";

/** The game's /reload, in the client's own words for it. */
function readReloadCommand(): string {
    const command = (_G as unknown as { SLASH_RELOADUI1?: unknown }).SLASH_RELOADUI1;
    return type(command) === "string" && command !== "" ? (command as string) : "/reload";
}

export class ProfilesWindowService {
    private window: OptionsWindow | undefined;
    /** The profile as a string to share, and one taken back in (the Share rows, and a copy of an imported profile). */
    private readonly share: ProfileShare;
    private tab: OptionsTab | undefined;
    /** Was the profile copied or reset since the interface loaded, so a reload is wanted? */
    private isReloadWaiting = false;

    constructor(
        private readonly settings: AddonSettingsService,
        private readonly locale: AddonLocale,
        private readonly messages: MessagesService,
    ) {
        this.share = new ProfileShare(settings);
    }

    /** Opens the window (built the first time); not in a fight. */
    open(): void {
        if (InCombatLockdown()) {
            this.messages.say(this.locale.getText("MSG_NOT_IN_COMBAT"));
            return;
        }
        this.window ??= this.buildWindow();
        this.window.open();
    }

    /** A fight starts: the window closes. */
    @OnGameEvent("PLAYER_REGEN_DISABLED")
    hideForCombat(): void {
        if (this.window?.isShown() === true) this.window.hide();
    }

    private buildWindow(): OptionsWindow {
        const readText = (key: TextKey) => this.locale.getText(key);
        const window = new OptionsWindow(
            "GlowingBarsProfiles",
            readText("PROFILES_TITLE"),
            {
                defaults: readText("BTN_DEFAULTS"),
                question: readText("MSG_DEFAULTS_QUESTION"),
                reset: readText("BTN_RESET"),
                cancel: readText("BTN_CANCEL"),
            },
            { width: BASIC_WINDOW_WIDTH, height: WINDOW_HEIGHT },
        );
        // Back to the settings, where it opens from, at the top left
        window.addTopLeftButton(readText("BTN_SETTINGS"), () => SlashCmdList[COMMAND]?.("settings", undefined as never));
        const tab = window.addTab(readText("TAB_PROFILES"), false);
        tab.addHeader(readText("HDR_PROFILE"));
        this.addActiveRow(tab, window);
        this.addUsedByRow(tab);
        const host: ShareRowsHost = {
            controlLeft: CONTROL_LEFT,
            confirmThenAskReload: (question, name, yesText, act) => this.confirmThenAskReload(window, question, name, yesText, act),
            confirmTextThenAskReload: (question, yesText, act) => this.confirmTextThenAskReload(window, question, yesText, act),
            confirm: (question, yesText, onYes) => window.confirm(question, this.locale.getText(yesText), onYes),
            tell: (message) => window.tell(message, this.locale.getText("BTN_OK")),
        };
        new ProfileNameRows(this.settings, this.locale, this.messages).addRows(tab, host);
        this.addCopyRow(tab, window);
        this.addResetRow(tab, window);
        this.addDeleteRow(tab, window);
        this.addNewCharactersRow(tab);
        this.addReloadRow(tab);
        new ProfileShareRows(this.share, this.locale, this.messages).addRows(tab, host);
        this.tab = tab;
        return window;
    }

    /** The profile this character is on, by name, and a dropdown of every profile to switch to (asked first, then reloaded). */
    private addActiveRow(tab: OptionsTab, window: OptionsWindow): void {
        const row = tab.createRow(this.locale.getText("OPT_ACTIVE_PROFILE"), this.locale.getText("TIP_ACTIVE_PROFILE"));
        const button = this.createButton(row, CONTROL_LEFT, findChoiceWidth(tab));
        const pick = (value?: unknown) =>
            // A profile an import made hands over the spells added in its string, as Copy from does
            this.confirmThenAskReload(window, "Q_SWITCH_PROFILE", value as string, "BTN_SWITCH", () =>
                this.share.useImported(value as string),
            );
        connectChoiceMenu(button, () =>
            this.settings.listProfileNames().map((name) => ({
                label: name,
                isChosen: () => name === this.settings.getProfileName(),
                choose: () => {
                    if (name !== this.settings.getProfileName()) pick(name);
                },
            })),
        );
        tab.addControl(row, {
            variable: `${VARIABLE_PREFIX}_activeProfile`,
            apply: pick,
            refresh: () => button.SetText(this.settings.getProfileName()),
            setEnabled: (isEnabled) => button.SetEnabled(isEnabled),
            reset: () => undefined,
        });
    }

    /**
     * How many characters are on this profile, and a list of them on a click (this one marked); only while another one is on
     * it too: a profile of one's own says nothing.
     */
    private addUsedByRow(tab: OptionsTab): void {
        const row = tab.createRow(this.locale.getText("OPT_USED_BY"), this.locale.getText("TIP_USED_BY"));
        const button = this.createButton(row, CONTROL_LEFT, findChoiceWidth(tab));
        const listUsers = () => this.settings.listProfileUsers(this.settings.getProfileName());
        connectChoiceMenu(button, () =>
            listUsers().map((user) => ({ label: user.description, isChosen: () => user.isThisCharacter, choose: () => undefined })),
        );
        tab.addControl(row, {
            variable: `${VARIABLE_PREFIX}_usedBy`,
            apply: () => undefined,
            refresh: () => button.SetText(string.format(this.locale.getText("USED_BY_COUNT"), listUsers().length)),
            setEnabled: (isEnabled) => button.SetEnabled(isEnabled),
        }).showWhen(() => listUsers().length > 1);
    }

    /** A dropdown of the other profiles: the one picked is copied into this one's, asked first. */
    private addCopyRow(tab: OptionsTab, window: OptionsWindow): void {
        const row = tab.createRow(this.locale.getText("OPT_COPY_PROFILE"), this.locale.getText("TIP_COPY_PROFILE"));
        const button = this.createButton(row, CONTROL_LEFT, findChoiceWidth(tab));
        button.SetText("...");
        const pick = (value?: unknown) =>
            this.confirmThenAskReload(window, "Q_COPY_PROFILE", value as string, "BTN_COPY", () => {
                if (!this.settings.copyProfile(value as string)) return false;
                // A profile an import made carries the spells added in its string
                this.share.takeImportedSpells(value as string);
                return true;
            });
        connectChoiceMenu(button, () =>
            this.settings
                .listProfileNames()
                .filter((name) => name !== this.settings.getProfileName())
                .map((name) => ({ label: name, isChosen: () => false, choose: () => pick(name) })),
        );
        tab.addControl(row, {
            variable: `${VARIABLE_PREFIX}_copyProfile`,
            apply: pick,
            refresh: () => button.SetEnabled(this.settings.listProfileNames().length > 1),
            setEnabled: (isEnabled) => button.SetEnabled(isEnabled),
            reset: () => undefined,
        });
    }

    private addResetRow(tab: OptionsTab, window: OptionsWindow): void {
        const row = tab.createRow(this.locale.getText("OPT_RESET_PROFILE"), this.locale.getText("TIP_RESET_PROFILE"));
        const button = this.createButton(row, CONTROL_LEFT, BUTTON_WIDTH);
        button.SetText(this.locale.getText("BTN_RESET_PROFILE"));
        const reset = () =>
            this.confirmThenAskReload(window, "Q_RESET_PROFILE", this.settings.getProfileName(), "BTN_RESET_PROFILE", () => {
                this.settings.resetProfile();
                return true;
            });
        button.SetScript("OnClick", () => reset());
        tab.addControl(row, {
            variable: `${VARIABLE_PREFIX}_resetProfile`,
            apply: reset,
            refresh: () => undefined,
            setEnabled: (isEnabled) => button.SetEnabled(isEnabled),
            reset: () => undefined,
        });
    }

    /** A dropdown of the other characters' profiles: the one picked is deleted, asked first (no reload: this one stays as it is). */
    private addDeleteRow(tab: OptionsTab, window: OptionsWindow): void {
        const row = tab.createRow(this.locale.getText("OPT_DELETE_PROFILE"), this.locale.getText("TIP_DELETE_PROFILE"));
        const button = this.createButton(row, CONTROL_LEFT, findChoiceWidth(tab));
        button.SetText("...");
        const pick = (value?: unknown) => {
            const name = value as string;
            const users = this.settings.listProfileUsers(name);
            const question =
                users.length > 0
                    ? string.format(this.locale.getText("Q_DELETE_USED_PROFILE"), name, users.map((user) => user.name).join(", "))
                    : string.format(this.locale.getText("Q_DELETE_PROFILE"), name);
            window.confirm(question, this.locale.getText("BTN_DELETE"), () => {
                if (this.settings.deleteProfile(name)) tab.refresh();
            });
        };
        connectChoiceMenu(button, () =>
            this.listOtherProfiles().map((name) => ({ label: name, isChosen: () => false, choose: () => pick(name) })),
        );
        tab.addControl(row, {
            variable: `${VARIABLE_PREFIX}_deleteProfile`,
            apply: pick,
            refresh: () => button.SetEnabled(this.listOtherProfiles().length > 0),
            setEnabled: (isEnabled) => button.SetEnabled(isEnabled),
            reset: () => undefined,
        });
    }

    /** The profile a new character starts on: its own (the default), or one picked; no reload, it is for the next new one. */
    private addNewCharactersRow(tab: OptionsTab): void {
        const row = tab.createRow(this.locale.getText("OPT_NEW_CHARACTERS"), this.locale.getText("TIP_NEW_CHARACTERS"));
        const button = this.createButton(row, CONTROL_LEFT, findChoiceWidth(tab));
        const own = this.locale.getText("NEW_CHARACTERS_OWN");
        const pick = (value?: unknown) => {
            this.settings.setNewCharacterProfile(value === "" || type(value) !== "string" ? undefined : (value as string));
            tab.refresh();
        };
        connectChoiceMenu(button, () =>
            ["", ...this.settings.listProfileNames()].map((name) => ({
                label: name === "" ? own : name,
                isChosen: () => (this.settings.getNewCharacterProfile() ?? "") === name,
                choose: () => pick(name),
            })),
        );
        tab.addControl(row, {
            variable: `${VARIABLE_PREFIX}_newCharacters`,
            apply: pick,
            refresh: () => button.SetText(this.settings.getNewCharacterProfile() ?? own),
            setEnabled: (isEnabled) => button.SetEnabled(isEnabled),
            reset: () => undefined,
        });
    }

    /** The profiles of the account but this character's own. */
    private listOtherProfiles(): string[] {
        return this.settings.listProfileNames().filter((name) => name !== this.settings.getProfileName());
    }

    /**
     * Reloads the interface by the game's own command, as typed (a secure button: Forever blocks the addon's call); only once
     * there is something to load. Never in a fight: the window closes as one starts.
     */
    private addReloadRow(tab: OptionsTab): void {
        const row = tab.createRow(this.locale.getText("OPT_PROFILE_RELOAD"), this.locale.getText("TIP_PROFILE_RELOAD"));
        const button = CreateFrame("Button", undefined, row, "SecureActionButtonTemplate, UIPanelButtonTemplate");
        button.SetSize(BUTTON_WIDTH, 22);
        button.SetPoint("LEFT", row, "LEFT", CONTROL_LEFT, 0);
        button.SetText(this.locale.getText("BTN_RELOAD"));
        button.SetAttribute("type", "macro");
        button.SetAttribute("macrotext", readReloadCommand());
        // Down or up, as the player's Cast on key down asks
        button.RegisterForClicks("AnyUp", "AnyDown");
        tab.addControl(row, {
            variable: `${VARIABLE_PREFIX}_reloadProfile`,
            apply: () => C_UI.Reload(),
            setEnabled: (isEnabled) => button.SetEnabled(isEnabled),
        }).showWhen(() => this.isReloadWaiting);
    }

    /**
     * Asks first; on yes, `act` and, when it took, a second question: Reload now (the game's own command, as Forever blocks a
     * reload from an addon's click), or Not yet, with the Reload row there for later. The settings are read as the interface loads.
     */
    private confirmThenAskReload(window: OptionsWindow, question: TextKey, name: string, yesText: TextKey, act: () => boolean): void {
        this.confirmTextThenAskReload(window, string.format(this.locale.getText(question), name), yesText, act);
    }

    /** As confirmThenAskReload, with the question's words as they are. */
    private confirmTextThenAskReload(window: OptionsWindow, question: string, yesText: TextKey, act: () => boolean): void {
        window.confirm(question, this.locale.getText(yesText), () => {
            if (!act()) return;
            this.isReloadWaiting = true;
            this.tab?.refresh();
            // Not yet: the Reload row stays for later
            const readText = (key: TextKey) => this.locale.getText(key);
            window.confirmCommand(readText("Q_RELOAD_NOW"), readText("BTN_RELOAD"), readReloadCommand(), readText("BTN_NOT_YET"));
        });
    }

    private createButton(row: Frame, left: number, width: number): Button {
        const button = CreateFrame("Button", undefined, row, "UIPanelButtonTemplate");
        button.SetSize(width, 22);
        button.SetPoint("LEFT", row, "LEFT", left, 0);
        // A name longer than the button is cut short with "...", not spilled over its edges
        const label = button.GetFontString();
        label?.SetWidth(width - 16);
        label?.SetWordWrap(false);
        return button;
    }
}

/** A dropdown: from where the controls start to the right edge of the row. */
function findChoiceWidth(tab: OptionsTab): number {
    return tab.getRowWidth() - CONTROL_LEFT;
}

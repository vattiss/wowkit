// The Profiles window's rows that name profiles: a new one (empty, or a copy of the active one) this character goes on
// after a question and a reload, and the active one renamed, for every character on it. A name is cleaned of the game's
// escape codes; an empty or taken one changes nothing, and the chat says why.
import type { MessagesService, OptionsTab } from "@wowkit/ui";
import type { AddonLocale } from "../locale/locale.interface";
import type { TextKey } from "../locale/texts.constants";
import type { AddonSettingsService } from "../settings/settings.interface";
import type { ShareRowsHost } from "./profile-share-rows";

const BUTTON_WIDTH = 64;
const MAX_NAME_LENGTH = 48;
/** The start of each control's name, so the window's controls are found by it. */
const VARIABLE_PREFIX = "GlowingBars";

export class ProfileNameRows {
    constructor(
        private readonly settings: AddonSettingsService,
        private readonly locale: AddonLocale,
        private readonly messages: MessagesService,
    ) {}

    addRows(tab: OptionsTab, host: ShareRowsHost): void {
        this.addNewRow(tab, host);
        this.addRenameRow(tab, host.controlLeft);
    }

    /** A name, then Empty or Copy: a new profile this character goes on, asked first, then reloaded. */
    private addNewRow(tab: OptionsTab, host: ShareRowsHost): void {
        const left = host.controlLeft;
        const row = tab.createRow(this.locale.getText("OPT_NEW_PROFILE"), this.locale.getText("TIP_NEW_PROFILE"));
        const box = this.createBox(row, left + 6, tab.getRowWidth() - left - BUTTON_WIDTH * 2 - 20);
        const start = (isCopy: boolean) => {
            const name = this.readName(box);
            if (name === undefined) return;
            host.confirmThenAskReload("Q_NEW_PROFILE", name, "BTN_START", () => this.settings.createProfile(name, isCopy));
        };
        const empty = this.createButton(row, tab.getRowWidth() - BUTTON_WIDTH * 2 - 4, "BTN_EMPTY", () => start(false));
        const copy = this.createButton(row, tab.getRowWidth() - BUTTON_WIDTH, "BTN_COPY_ACTIVE", () => start(true));
        tab.addControl(row, {
            variable: `${VARIABLE_PREFIX}_newProfile`,
            // A test types the name and says which: "Raid" starts it empty, "copy:Raid" as a copy
            apply: (value) => {
                const [isCopy, name] = this.splitTestValue(value);
                box.SetText(name);
                start(isCopy);
            },
            setEnabled: (isEnabled) => {
                empty.SetEnabled(isEnabled);
                copy.SetEnabled(isEnabled);
            },
        });
    }

    /** A new name for the active profile: no reload, as only its name changes. */
    private addRenameRow(tab: OptionsTab, left: number): void {
        const row = tab.createRow(this.locale.getText("OPT_RENAME_PROFILE"), this.locale.getText("TIP_RENAME_PROFILE"));
        const box = this.createBox(row, left + 6, tab.getRowWidth() - left - BUTTON_WIDTH - 14);
        const applyRename = () => {
            const name = this.readName(box);
            if (name === undefined) return;
            if (!this.settings.changeProfileName(name)) return this.messages.say(this.locale.getText("MSG_PROFILE_NAME_TAKEN"));
            box.SetText("");
            this.messages.say(string.format(this.locale.getText("MSG_PROFILE_RENAMED"), name));
            tab.refresh();
        };
        const button = this.createButton(row, tab.getRowWidth() - BUTTON_WIDTH, "BTN_RENAME", applyRename);
        tab.addControl(row, {
            variable: `${VARIABLE_PREFIX}_renameProfile`,
            apply: (value) => {
                box.SetText(type(value) === "string" ? (value as string) : "");
                applyRename();
            },
            setEnabled: (isEnabled) => button.SetEnabled(isEnabled),
        });
    }

    /** The name typed, cleaned of escape codes and spaces around it, and cut short; undefined (said why) when empty or taken. */
    private readName(box: EditBox): string | undefined {
        const [plain] = string.gsub(box.GetText(), "[|%c]", "");
        const [name] = string.gsub(plain, "^%s*(.-)%s*$", "%1");
        if (name === "") {
            this.messages.say(this.locale.getText("MSG_PROFILE_NAME_EMPTY"));
            return undefined;
        }
        const cut = name.substring(0, MAX_NAME_LENGTH);
        if (this.settings.listProfileNames().includes(cut)) {
            this.messages.say(this.locale.getText("MSG_PROFILE_NAME_TAKEN"));
            return undefined;
        }
        return cut;
    }

    private splitTestValue(value: unknown): [isCopy: boolean, name: string] {
        const text = type(value) === "string" ? (value as string) : "";
        return text.substring(0, 5) === "copy:" ? [true, text.substring(5)] : [false, text];
    }

    private createBox(row: Frame, left: number, width: number): EditBox {
        const box = CreateFrame("EditBox", undefined, row, "InputBoxTemplate");
        box.SetSize(width, 20);
        box.SetPoint("LEFT", row, "LEFT", left, 0);
        box.SetAutoFocus(false);
        box.SetScript("OnEscapePressed", () => box.ClearFocus());
        return box;
    }

    private createButton(row: Frame, left: number, text: TextKey, onClick: () => void): Button {
        const button = CreateFrame("Button", undefined, row, "UIPanelButtonTemplate");
        button.SetSize(BUTTON_WIDTH, 22);
        button.SetPoint("LEFT", row, "LEFT", left, 0);
        button.SetText(this.locale.getText(text));
        button.SetScript("OnClick", onClick);
        return button;
    }
}

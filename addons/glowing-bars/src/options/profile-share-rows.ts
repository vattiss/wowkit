// The Share rows of the Profiles window (issue #93): this profile as a string to copy, and a pasted one taken in, into this
// profile (asked first, then reloaded) or as a profile of its own. A string that cannot be taken in changes nothing, and
// the chat says why.
import type { MessagesService, OptionsTab } from "@wowkit/ui";
import type { AddonLocale } from "../locale/locale.interface";
import type { TextKey } from "../locale/texts.constants";
import type { ProfileShare, SharedProfile } from "../settings/profile-share";

const BUTTON_WIDTH = 80;
/** The start of each control's name, so the window's controls are found by it. */
const VARIABLE_PREFIX = "GlowingBars";

/** What the window lends the rows: where controls start, and its questions (one that ends in a reload, of a text or a name). */
export interface ShareRowsHost {
    controlLeft: number;
    confirmThenAskReload: (question: TextKey, name: string, yesText: TextKey, act: () => boolean) => void;
    confirmTextThenAskReload: (question: string, yesText: TextKey, act: () => boolean) => void;
    confirm: (question: string, yesText: TextKey, onYes: () => void) => void;
    /** What went wrong, in a box with an OK button. */
    showMessage: (message: string) => void;
}

/** How tall the box a string is pasted into is: a few lines, to see the whole string went in. */
const PASTE_HEIGHT = 64;

export class ProfileShareRows {
    private importBox: EditBox | undefined;
    private host: ShareRowsHost | undefined;

    constructor(
        private readonly share: ProfileShare,
        private readonly locale: AddonLocale,
        private readonly messages: MessagesService,
    ) {}

    addRows(tab: OptionsTab, host: ShareRowsHost): void {
        this.host = host;
        tab.addHeader(this.locale.getText("HDR_SHARE_PROFILE"));
        this.addExportRow(tab, host.controlLeft);
        this.addImportBoxRow(tab, host.controlLeft);
        // A summary first: what of this profile it changes, and the spells it brings; nothing changes until Import
        this.addImportRow(tab, host.controlLeft, "OPT_IMPORT_INTO", "TIP_IMPORT_INTO", "importInto", (shared) =>
            host.confirmTextThenAskReload(this.describeImport("Q_IMPORT_INTO_SUMMARY", shared), "BTN_IMPORT", () => {
                this.share.takeIntoMine(shared);
                return true;
            }),
        );
        this.addImportRow(tab, host.controlLeft, "OPT_IMPORT_NEW", "TIP_IMPORT_NEW", "importNew", (shared) =>
            host.confirm(this.describeImport("Q_IMPORT_NEW_SUMMARY", shared), "BTN_IMPORT", () => {
                const name = this.share.saveAsNew(shared);
                this.messages.say(string.format(this.locale.getText("MSG_IMPORTED_AS"), name));
                tab.refresh();
                // Then, if wanted, this character goes on it at once
                host.confirmThenAskReload("Q_USE_IMPORTED", name, "BTN_SWITCH", () => this.share.useImported(name));
            }),
        );
    }

    /** The Export button, and the box the string shows in, selected for Ctrl+C. */
    private addExportRow(tab: OptionsTab, left: number): void {
        const row = tab.createRow(this.locale.getText("OPT_EXPORT_PROFILE"), this.locale.getText("TIP_EXPORT_PROFILE"));
        const button = this.createButton(row, left, "BTN_EXPORT");
        const box = this.createBox(row, left + BUTTON_WIDTH + 12, tab.getRowWidth() - left - BUTTON_WIDTH - 16);
        const showExport = () => {
            const text = this.share.buildExport();
            if (text === undefined) return this.host?.showMessage(this.locale.getText("MSG_EXPORT_FAILED"));
            box.SetText(text);
            box.SetFocus();
            box.HighlightText();
            this.messages.say(this.locale.getText("MSG_EXPORTED"));
        };
        button.SetScript("OnClick", showExport);
        tab.addControl(row, {
            variable: `${VARIABLE_PREFIX}_exportProfile`,
            apply: showExport,
            setEnabled: (isEnabled) => button.SetEnabled(isEnabled),
        });
    }

    /** The box a string is pasted into: a few lines tall, scrolled, so the whole string can be seen. */
    private addImportBoxRow(tab: OptionsTab, left: number): void {
        const row = tab.createRow(this.locale.getText("OPT_IMPORT_STRING"), this.locale.getText("TIP_IMPORT_STRING"));
        const box = this.createPasteBox(row, left + 6, tab.getRowWidth() - left - 10);
        this.importBox = box;
        tab.addControl(
            row,
            {
                variable: `${VARIABLE_PREFIX}_importString`,
                apply: (value) => box.SetText(type(value) === "string" ? (value as string) : ""),
                setEnabled: (isEnabled) => (isEnabled ? box.Enable() : box.Disable()),
            },
            PASTE_HEIGHT + 8,
        );
    }

    /** The question of an import, with what it changes. */
    private describeImport(question: TextKey, shared: SharedProfile): string {
        const changes = this.share.countChanges(shared);
        return string.format(this.locale.getText(question), shared.name, changes.settings, changes.spells);
    }

    /** A box of several lines in a scrolled frame, on a dark ground; a click anywhere on it puts the cursor in it. */
    private createPasteBox(row: Frame, left: number, width: number): EditBox {
        const ground = row.CreateTexture(undefined, "BACKGROUND");
        ground.SetColorTexture(0, 0, 0, 0.5);
        ground.SetPoint("TOPLEFT", row, "TOPLEFT", left - 4, -2);
        ground.SetSize(width, PASTE_HEIGHT + 4);
        const scroll = CreateFrame("ScrollFrame", undefined, row, "UIPanelScrollFrameTemplate");
        scroll.SetPoint("TOPLEFT", row, "TOPLEFT", left, -4);
        // Room for its scroll bar on the right
        scroll.SetSize(width - 28, PASTE_HEIGHT);
        const box = CreateFrame("EditBox", undefined, scroll);
        box.SetMultiLine(true);
        box.SetAutoFocus(false);
        box.SetFontObject("ChatFontNormal");
        box.SetWidth(width - 28);
        box.SetMaxLetters(0);
        box.SetScript("OnEscapePressed", () => box.ClearFocus());
        scroll.SetScrollChild(box);
        scroll.EnableMouse(true);
        scroll.SetScript("OnMouseDown", () => box.SetFocus());
        return box;
    }

    /** A row whose Import button takes in the pasted string its way; one that cannot be taken in is told of in the chat. */
    private addImportRow(
        tab: OptionsTab,
        left: number,
        label: TextKey,
        tip: TextKey,
        variable: string,
        take: (shared: SharedProfile) => void,
    ): void {
        const row = tab.createRow(this.locale.getText(label), this.locale.getText(tip));
        const button = this.createButton(row, left, "BTN_IMPORT");
        const takePasted = () => {
            const shared = this.share.readImport(this.importBox?.GetText() ?? "");
            if (shared === "damaged" || shared === "newer") {
                this.host?.showMessage(this.locale.getText(shared === "newer" ? "MSG_IMPORT_NEWER" : "MSG_IMPORT_DAMAGED"));
                return;
            }
            take(shared);
        };
        button.SetScript("OnClick", takePasted);
        tab.addControl(row, {
            variable: `${VARIABLE_PREFIX}_${variable}`,
            apply: takePasted,
            setEnabled: (isEnabled) => button.SetEnabled(isEnabled),
        });
    }

    private createButton(row: Frame, left: number, text: TextKey): Button {
        const button = CreateFrame("Button", undefined, row, "UIPanelButtonTemplate");
        button.SetSize(BUTTON_WIDTH, 22);
        button.SetPoint("LEFT", row, "LEFT", left, 0);
        button.SetText(this.locale.getText(text));
        return button;
    }

    /** A box for a long string: no limit to its length, and no focus until clicked. */
    private createBox(row: Frame, left: number, width: number): EditBox {
        const box = CreateFrame("EditBox", undefined, row, "InputBoxTemplate");
        box.SetSize(width, 20);
        box.SetPoint("LEFT", row, "LEFT", left, 0);
        box.SetAutoFocus(false);
        box.SetMaxLetters(0);
        box.SetScript("OnEscapePressed", () => box.ClearFocus());
        return box;
    }
}

// The switch at the top of the Procs tab (beta): on, the proc rows light the procs (their rules in the Rules column); off, the
// built-in engine does, as before. While it is on and the player has old rules, a button makes the rows from them again.
import { DefaultsQuestion } from "@wowkit/ui";
import type { AddonLocale } from "../locale/locale.interface";
import type { AddonSettingsService } from "../settings/settings.interface";
import type { ProcRulesService } from "../glows/proc-rules.service";

/** The height of the switch and its words, with the gap under them. */
const SWITCH_HEIGHT = 56;
const RESTORE_WIDTH = 160;

/** The window the frame is in: the question covers it, over its strata. */
function findWindow(frame: Frame): Frame {
    let window = frame;
    let parent = frame.GetParent() as Frame | undefined;
    while (parent !== undefined && parent !== UIParent) {
        window = parent;
        parent = parent.GetParent() as Frame | undefined;
    }
    return window;
}

export class ProcsSwitch {
    private holder: Frame | undefined;
    private box: CheckButton | undefined;
    private restore: Button | undefined;
    private question: DefaultsQuestion | undefined;

    constructor(
        private readonly locale: AddonLocale,
        private readonly settings: AddonSettingsService,
        private readonly procRules: ProcRulesService,
    ) {}

    /** The switch at `top` of the content, `left` in, this wide; returns where it ends. */
    draw(content: Frame, top: number, left: number, width: number): number {
        const holder = this.holder ?? this.create(content);
        holder.ClearAllPoints();
        holder.SetPoint("TOPLEFT", content, "TOPLEFT", left, -top);
        holder.SetSize(width, SWITCH_HEIGHT);
        this.box!.SetChecked(this.procRules.isOn());
        this.restore!.SetShown(this.procRules.isOn() && this.procRules.hasOldRules());
        holder.Show();
        return top + SWITCH_HEIGHT;
    }

    hide(): void {
        this.holder?.Hide();
    }

    private create(content: Frame): Frame {
        const holder = CreateFrame("Frame", undefined, content);
        this.holder = holder;
        const box = CreateFrame("CheckButton", undefined, holder, "UICheckButtonTemplate");
        box.SetSize(24, 24);
        box.SetPoint("TOPLEFT", holder, "TOPLEFT", 0, 0);
        box.SetScript("OnClick", () => this.settings.change("shouldUseProcRules", box.GetChecked()));
        this.box = box;
        const title = holder.CreateFontString(undefined, "OVERLAY", "GameFontNormal");
        title.SetPoint("TOPLEFT", holder, "TOPLEFT", 30, -4);
        title.SetText(this.locale.getText("OPT_USE_PROC_RULES"));
        const info = holder.CreateFontString(undefined, "OVERLAY", "GameFontHighlightSmall");
        info.SetPoint("TOPLEFT", holder, "TOPLEFT", 30, -24);
        info.SetPoint("RIGHT", holder, "RIGHT", -(RESTORE_WIDTH + 10), 0);
        info.SetJustifyH("LEFT");
        info.SetText(this.locale.getText("INFO_USE_PROC_RULES"));
        this.restore = this.createRestore(holder);
        return holder;
    }

    /** Asks first: what the player changed in the rows since is gone. */
    private createRestore(holder: Frame): Button {
        const restore = CreateFrame("Button", undefined, holder, "UIPanelButtonTemplate");
        restore.SetSize(RESTORE_WIDTH, 22);
        restore.SetPoint("TOPRIGHT", holder, "TOPRIGHT", 0, 0);
        restore.SetText(this.locale.getText("BTN_RESTORE_OLD_RULES"));
        restore.SetScript("OnClick", () => {
            this.question ??= new DefaultsQuestion(findWindow(holder), "GlowingBarsRestoreRules", {
                question: "",
                reset: this.locale.getText("BTN_RESTORE_OLD_RULES"),
                cancel: this.locale.getText("BTN_CANCEL"),
            });
            const question = this.locale.getText("Q_RESTORE_OLD_RULES");
            this.question.confirm(question, this.locale.getText("BTN_RESTORE_OLD_RULES"), () => this.procRules.restoreOldRules());
        });
        return restore;
    }
}

// A rule set's line in the rules window: what it says (a click on it opens the editor), its Enabled and Log, its note (with
// Turn on where the Cooldown Manager needs a hand) and a bin far from Enabled. Made once a place and reused.
import type { AddonLocale } from "../locale/locale.interface";
import type { RuleSetFlag } from "../glows/proc-rows-edits";
import type { ProcRuleSet } from "../glows/proc-rows.interface";
import type { RuleSetNote } from "./proc-row-notes";
import { ALERT_ICON } from "./style-table.constants";

export const LINE_HEIGHT = 26;
/** Where each column of a line starts. */
export const AT = { words: 20, enabled: 334, log: 390, note: 436, bin: 674 };
const BIN_TEXTURE = "Interface\\Buttons\\UI-GroupLoot-Pass-Up";
const TURN_ON_WIDTH = 64;

/** What the window does for a line, by the line's place. */
export interface LineActions {
    setFlag(this: void, index: number, flag: RuleSetFlag, isOn: boolean): void;
    deleteRuleSet(this: void, index: number): void;
    openEditor(this: void, index: number): void;
    enableCdm(this: void): void;
    showTip(this: void, owner: Frame, text: string): void;
}

export interface SetLine {
    frame: Frame;
    words: FontString;
    enabled: CheckButton;
    log: CheckButton;
    icon: Texture;
    note: FontString;
    noteHover: Frame;
    turnOn: Button;
}

/** The note's width: up to the bin, less Turn on's place where it shows. */
function findNoteWidth(hasTurnOn: boolean): number {
    return AT.bin - AT.note - 26 - (hasTurnOn ? TURN_ON_WIDTH + 6 : 0);
}

export function fillSetLine(line: SetLine, words: string, ruleSet: ProcRuleSet, note: RuleSetNote | undefined, actions: LineActions): void {
    line.words.SetText(words);
    line.enabled.SetChecked(ruleSet.isOff !== true);
    line.log.SetChecked(ruleSet.isLogged === true);
    // The note takes Turn on's place where it has none, and two lines; one longer still says it all when pointed at
    const hasTurnOn = note?.hasTurnOn === true;
    line.note.SetWidth(findNoteWidth(hasTurnOn));
    line.note.SetText(note?.text ?? "");
    line.icon.SetShown(note?.isWarning === true);
    const tip = note?.tip ?? (line.note.IsTruncated() ? note?.text : undefined);
    line.noteHover.SetShown(tip !== undefined);
    line.noteHover.SetScript("OnEnter", () => actions.showTip(line.noteHover, tip ?? ""));
    line.turnOn.SetShown(hasTurnOn);
    line.frame.Show();
}

export function createSetLine(window: Frame, index: number, top: number, locale: AddonLocale, actions: LineActions): SetLine {
    const frame = CreateFrame("Frame", undefined, window);
    frame.SetSize(AT.bin + 24, LINE_HEIGHT);
    frame.SetPoint("TOPLEFT", window, "TOPLEFT", 0, -top);
    const words = frame.CreateFontString(undefined, "OVERLAY", "GameFontHighlightSmall");
    words.SetPoint("LEFT", frame, "LEFT", AT.words, 0);
    words.SetWidth(AT.enabled - AT.words - 8);
    words.SetJustifyH("LEFT");
    frame.EnableMouse(true);
    frame.SetScript("OnEnter", () => actions.showTip(frame, `${words.GetText() ?? ""}\n${locale.getText("TIP_RULES_EDIT")}`));
    frame.SetScript("OnLeave", () => GameTooltip.Hide());
    frame.SetScript("OnMouseUp", () => actions.openEditor(index));
    const enabled = createBox(frame, AT.enabled, (isChecked) => actions.setFlag(index, "isOff", !isChecked));
    const log = createBox(frame, AT.log, (isChecked) => actions.setFlag(index, "isLogged", isChecked));
    log.SetScript("OnEnter", () => actions.showTip(log, locale.getText("TIP_RULES_LOG")));
    log.SetScript("OnLeave", () => GameTooltip.Hide());
    const icon = frame.CreateTexture(undefined, "ARTWORK");
    icon.SetSize(16, 16);
    icon.SetPoint("LEFT", frame, "LEFT", AT.note, 0);
    icon.SetTexture(ALERT_ICON);
    const note = frame.CreateFontString(undefined, "OVERLAY", "GameFontNormalSmall");
    note.SetPoint("LEFT", frame, "LEFT", AT.note + 18, 0);
    note.SetWidth(findNoteWidth(false));
    note.SetHeight(LINE_HEIGHT);
    note.SetJustifyH("LEFT");
    note.SetWordWrap(true);
    note.SetMaxLines(2);
    const noteHover = CreateFrame("Frame", undefined, frame);
    noteHover.SetAllPoints(note);
    noteHover.EnableMouse(true);
    noteHover.SetScript("OnLeave", () => GameTooltip.Hide());
    const turnOn = createTurnOn(frame, locale, actions);
    createBin(frame, locale, () => actions.deleteRuleSet(index), actions);
    return { frame, words, enabled, log, icon, note, noteHover, turnOn };
}

function createBox(frame: Frame, x: number, onClick: (this: void, isChecked: boolean) => void): CheckButton {
    const box = CreateFrame("CheckButton", undefined, frame, "UICheckButtonTemplate");
    box.SetSize(24, 24);
    box.SetPoint("LEFT", frame, "LEFT", x, 0);
    box.SetScript("OnClick", () => onClick(box.GetChecked()));
    return box;
}

/** Gives the addon full access to the Cooldown Manager, which then tracks the buff (from the next /reload). */
function createTurnOn(frame: Frame, locale: AddonLocale, actions: LineActions): Button {
    const turnOn = CreateFrame("Button", undefined, frame, "UIPanelButtonTemplate");
    turnOn.SetSize(TURN_ON_WIDTH, 20);
    turnOn.SetPoint("LEFT", frame, "LEFT", AT.bin - TURN_ON_WIDTH - 6, 0);
    turnOn.SetText(locale.getText("BTN_TURN_ON"));
    turnOn.SetScript("OnClick", () => actions.enableCdm());
    turnOn.SetScript("OnEnter", () => actions.showTip(turnOn, locale.getText("TIP_CDM_TURN_ON")));
    turnOn.SetScript("OnLeave", () => GameTooltip.Hide());
    return turnOn;
}

function createBin(frame: Frame, locale: AddonLocale, onClick: (this: void) => void, actions: LineActions): void {
    const bin = CreateFrame("Button", undefined, frame);
    bin.SetSize(20, 20);
    bin.SetPoint("LEFT", frame, "LEFT", AT.bin, 0);
    bin.SetNormalTexture(BIN_TEXTURE);
    bin.SetScript("OnEnter", () => actions.showTip(bin, locale.getText("TIP_RULES_DELETE")));
    bin.SetScript("OnLeave", () => GameTooltip.Hide());
    bin.SetScript("OnClick", onClick);
}

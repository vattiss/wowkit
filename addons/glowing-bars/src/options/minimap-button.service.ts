// The button at the edge of the minimap: a left-click opens the table of looks, a right-click the settings, a Shift-click
// the Welcome tab, and a Ctrl+Shift-click hides it (its switch on the General tab shows it again). It is dragged around the
// minimap, and a minimap button bag (MinimapButtonBag) takes it in, as a named child of the minimap with a click script.
import { OnEvent, type OnFirstLogin } from "@wowkit/core";
import type { MessagesService, OptionsService } from "@wowkit/ui";
import type { AddonLocale } from "../locale/locale.interface";
import type { AddonSettingsService } from "../settings/settings.interface";
import type { StyleTableService } from "./style-table.service";
import type { WelcomeService } from "./welcome.service";
import { LOGO_TEXTURE } from "./welcome-tab";

export const MINIMAP_BUTTON_NAME = "GlowingBarsMinimapButton";
const SHOWN_KEY = "isMinimapButtonShown";
const ANGLE_KEY = "minimapButtonAngle";
/** The size of the game's own minimap buttons, and the ring around them. */
const BUTTON_SIZE = 31;
const BORDER_SIZE = 53;
const ICON_SIZE = 18;
/** How far out of the minimap's edge the button's middle is. */
const EDGE_GAP = 10;
/** The gold of a tooltip's title. */
const TITLE_COLOR = { r: 1, g: 0.82, b: 0 };

export class MinimapButtonService implements OnFirstLogin {
    private button: Button | undefined;
    /** Where the button is while it is dragged: saved when it is let go. */
    private dragAngle: number | undefined;

    constructor(
        private readonly table: StyleTableService,
        private readonly options: OptionsService,
        private readonly welcome: WelcomeService,
        private readonly settings: AddonSettingsService,
        private readonly locale: AddonLocale,
        private readonly messages: MessagesService,
    ) {}

    onFirstLogin(): void {
        // A user interface without the minimap (replaced by another addon) has nowhere to put it
        if ((_G as unknown as { Minimap?: Frame }).Minimap === undefined) return;
        const button = CreateFrame("Button", MINIMAP_BUTTON_NAME, Minimap);
        this.button = button;
        button.SetSize(BUTTON_SIZE, BUTTON_SIZE);
        button.SetFrameStrata("MEDIUM");
        button.SetFrameLevel(8);
        this.addTextures(button);
        button.RegisterForClicks("LeftButtonUp", "RightButtonUp");
        button.SetScript("OnClick", (_self, mouseButton) => this.openFor(mouseButton));
        button.RegisterForDrag("LeftButton");
        button.SetScript("OnDragStart", () => this.startDrag());
        button.SetScript("OnDragStop", () => this.stopDrag());
        button.SetScript("OnEnter", () => this.showTooltip());
        button.SetScript("OnLeave", () => GameTooltip.Hide());
        this.setAngle(this.settings.get(ANGLE_KEY));
        button.SetShown(this.settings.get(SHOWN_KEY));
    }

    /** Only its own switch shows or hides it: a button bag that took it in keeps it as it wants. */
    @OnEvent("setting.changed")
    applySetting(key: string): void {
        if (key === SHOWN_KEY) this.button?.SetShown(this.settings.get(SHOWN_KEY));
    }

    private addTextures(button: Button): void {
        const background = button.CreateTexture(undefined, "BACKGROUND");
        background.SetSize(20, 20);
        background.SetPoint("TOPLEFT", button, "TOPLEFT", 7, -5);
        background.SetTexture("Interface\\Minimap\\UI-Minimap-Background");
        const icon = button.CreateTexture(undefined, "ARTWORK");
        icon.SetSize(ICON_SIZE, ICON_SIZE);
        icon.SetPoint("TOPLEFT", button, "TOPLEFT", 7, -6);
        icon.SetTexture(LOGO_TEXTURE);
        const border = button.CreateTexture(undefined, "OVERLAY");
        border.SetSize(BORDER_SIZE, BORDER_SIZE);
        border.SetPoint("TOPLEFT", button, "TOPLEFT", 0, 0);
        border.SetTexture("Interface\\Minimap\\MiniMap-TrackingBorder");
        button.SetHighlightTexture("Interface\\Minimap\\UI-Minimap-ZoomButton-Highlight");
    }

    private openFor(mouseButton: string): void {
        if (mouseButton === "LeftButton" && IsControlKeyDown() && IsShiftKeyDown()) this.hideButton();
        else if (IsShiftKeyDown()) this.options.open(this.welcome.getTab());
        else if (mouseButton === "RightButton") this.options.open();
        else this.table.toggle();
    }

    /** Its switch goes off, which hides it; the chat says where to switch it on again. */
    private hideButton(): void {
        GameTooltip.Hide();
        this.settings.change(SHOWN_KEY, false);
        this.messages.say(this.locale.getText("MSG_MINIMAP_HIDDEN"));
    }

    private showTooltip(): void {
        GameTooltip.SetOwner(this.button!, "ANCHOR_LEFT");
        GameTooltip.SetText(this.locale.getText("TITLE"), TITLE_COLOR.r, TITLE_COLOR.g, TITLE_COLOR.b);
        GameTooltip.AddLine(this.locale.getText("MINIMAP_TIP"), 1, 1, 1);
        GameTooltip.Show();
    }

    private startDrag(): void {
        GameTooltip.Hide();
        this.button!.SetScript("OnUpdate", () => this.trackCursor());
    }

    private stopDrag(): void {
        this.button!.SetScript("OnUpdate", undefined);
        if (this.dragAngle !== undefined) this.settings.change(ANGLE_KEY, this.dragAngle);
        this.dragAngle = undefined;
    }

    /** The button goes to where the mouse is around the minimap's middle. */
    private trackCursor(): void {
        const [centerX, centerY] = Minimap.GetCenter();
        if (centerX === undefined || centerY === undefined) return;
        const [cursorX, cursorY] = GetCursorPosition();
        const scale = Minimap.GetEffectiveScale();
        this.dragAngle = math.deg(math.atan2(cursorY / scale - centerY, cursorX / scale - centerX)) % 360;
        this.setAngle(this.dragAngle);
    }

    private setAngle(angle: number): void {
        const radius = Minimap.GetWidth() / 2 + EDGE_GAP;
        const button = this.button!;
        button.ClearAllPoints();
        button.SetPoint("CENTER", Minimap, "CENTER", math.cos(math.rad(angle)) * radius, math.sin(math.rad(angle)) * radius);
    }
}

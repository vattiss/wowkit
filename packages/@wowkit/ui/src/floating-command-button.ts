// A secure button that runs the game's command as typed (/reload, /cdm): what the game blocks from an addon's own click, or
// taints. It is not a child of the window it shows in, nor anchored to it: a frame with a protected child or anchor is
// protected too, and the game then lets no addon pass the keys of a protected window on (the player could not walk while it
// is open). It is a child of UIParent, put over its place in the window on every frame drawn while the window is open,
// shown while its place is (its tab and row shown, inside the scrolled area, no box asking over it), and hidden with the
// window. It is drawn in the layer above the window's: the window comes in front of everything of its own layer when it
// opens or is clicked (Raise). Out of a fight only: the windows close as one starts, before the game locks protected frames.

/** The layer above each: the button's, over its window's. */
const LAYER_ABOVE: { [strata: string]: FrameStrata | undefined } = {
    BACKGROUND: "LOW",
    LOW: "MEDIUM",
    MEDIUM: "HIGH",
    HIGH: "DIALOG",
    DIALOG: "FULLSCREEN",
    FULLSCREEN: "FULLSCREEN_DIALOG",
    FULLSCREEN_DIALOG: "TOOLTIP",
};

/** Where the button shows: its place, a frame in the window of the button's size, and the area that cuts it off. */
export interface FloatingPlace {
    window: Frame;
    /** A plain frame of the window, sized and anchored where the button goes. */
    place: Frame;
    /** The scrolled area the place is in: out of it, the button hides. */
    clip?: Frame;
    /** Its level in the layer above the window's: a box's button over a row's. */
    levelAbove: number;
    /** Is a box asking over the window? The button of a row then hides, as the box's shade covers the row. */
    isCovered?: (this: void) => boolean;
}

/** The secure button over its place, running `command` (as typed) when clicked; its text can be changed later. */
export function createFloatingCommandButton(text: string, command: string, at: FloatingPlace): Button {
    const button = CreateFrame("Button", undefined, UIParent, "SecureActionButtonTemplate, UIPanelButtonTemplate");
    button.SetText(text);
    button.SetAttribute("type", "macro");
    button.SetAttribute("macrotext", command);
    // Down or up, as the player's Cast on key down asks
    button.RegisterForClicks("AnyUp", "AnyDown");
    button.Hide();
    const update = () => updateButtonPlace(button, at);
    at.window.HookScript("OnShow", update);
    at.window.HookScript("OnUpdate", update);
    at.window.HookScript("OnHide", () => {
        if (!InCombatLockdown()) button.Hide();
    });
    return button;
}

/** Over its place, of its size, while the place is on the screen; hidden while it is not. */
function updateButtonPlace(button: Button, at: FloatingPlace): void {
    if (InCombatLockdown()) return;
    if (!at.place.IsVisible() || !isInside(at.place, at.clip) || at.isCovered?.() === true) {
        if (button.IsShown()) button.Hide();
        return;
    }
    const left = at.place.GetLeft() as number | undefined;
    const bottom = at.place.GetBottom() as number | undefined;
    if (left !== undefined && bottom !== undefined) {
        // The place's coordinates are of its own scale; the button's of UIParent's
        const scale = (at.place.GetEffectiveScale() as number) / (button.GetEffectiveScale() as number);
        button.ClearAllPoints();
        button.SetPoint("BOTTOMLEFT", UIParent, "BOTTOMLEFT", left * scale, bottom * scale);
        button.SetSize((at.place.GetWidth() as number) * scale, (at.place.GetHeight() as number) * scale);
    }
    button.SetFrameStrata(LAYER_ABOVE[at.window.GetFrameStrata() as string] ?? "FULLSCREEN");
    button.SetFrameLevel(at.levelAbove);
    if (!button.IsShown()) button.Show();
}

/** Is the place's middle inside the scrolled area (or is there none to tell)? */
function isInside(place: Frame, clip: Frame | undefined): boolean {
    if (clip === undefined) return true;
    const [, middle] = place.GetCenter();
    const top = clip.GetTop() as number | undefined;
    const bottom = clip.GetBottom() as number | undefined;
    if (middle === undefined || top === undefined || bottom === undefined) return true;
    return middle <= top && middle >= bottom;
}

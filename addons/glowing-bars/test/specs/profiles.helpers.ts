// Opening the Profiles window as a player does: by the button at the top left of the settings.
import type { FakeFrame, World } from "@wowkit/test-kit";

export function openProfilesWindow(world: World): void {
    world.openOptions();
    world.advance(1);
    const settings = world.frames.find((frame) => frame.name === "GlowingBarsOptions")!;
    const button = world.frames.find((frame) => frame.parent === settings && frame.text === "Profiles")!;
    button.scripts.OnClick!(button);
    world.advance(1);
}

/** Is the frame on the screen: shown, and every frame it is in too? */
function isOnScreen(frame: FakeFrame | undefined): boolean {
    for (let each = frame; each !== undefined; each = each.parent) if (!each.isShown) return false;
    return true;
}

/** The box the Profiles window shows over itself: its words and its buttons on the screen; empty while it shows none. */
export function readDialog(world: World): { text: string; buttons: string[] } {
    const box = world.frames.find((frame) => frame.name === "GlowingBarsProfilesQuestion");
    if (box === undefined || !isOnScreen(box)) return { text: "", buttons: [] };
    const buttons = world.frames.filter((frame) => frame.parent === box && frame.frameType === "Button" && frame.isShown);
    return { text: box.fontStrings[0]?.text ?? "", buttons: buttons.map((button) => button.text ?? "") };
}

/** A frame drawn: each open window of the addon puts its floating secure buttons over their places. */
export function drawWindows(world: World): void {
    for (const frame of world.frames) {
        if (frame.name?.startsWith("GlowingBars") === true && frame.IsVisible()) frame.scripts.OnUpdate?.(frame, 0);
    }
}

/** The secure buttons on the screen with this text, once a frame is drawn. */
export function findShownCommandButtons(world: World, text: string): FakeFrame[] {
    drawWindows(world);
    return world.frames.filter(
        (frame) => frame.template?.includes("SecureActionButtonTemplate") === true && frame.text === text && frame.isShown,
    );
}

/** Does the box offer the reload: Reload, by the game's own /reload (a secure button), or Not yet? */
export function isOfferingReload(world: World): boolean {
    const dialog = readDialog(world);
    const reloads = findShownCommandButtons(world, "Reload");
    return (
        dialog.text === "Done. Reload now to load the new settings?" &&
        dialog.buttons.includes("Not yet") &&
        reloads.some((button) => button.attributes?.type === "macro" && button.attributes?.macrotext === "/reload")
    );
}

/** Does the box tell this (what went wrong), with OK alone? */
export const isTelling = (world: World, words: string): boolean => {
    const dialog = readDialog(world);
    return dialog.text.includes(words) && dialog.buttons.length === 1 && dialog.buttons[0] === "OK";
};

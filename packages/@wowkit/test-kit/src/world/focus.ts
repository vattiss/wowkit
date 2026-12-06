// The keyboard of the game's edit boxes: one box at a time takes it, and its scripts are told as in the game. And which
// window is in front: the one brought there last (Raise).
import type { FakeFrame, FrameRegistry } from "./frames";

/**
 * An edit box takes the keyboard (SetFocus) and gives it up (ClearFocus), and its text set (SetText) is told too (OnTextChanged,
 * not typed by the player): its scripts are told as the game does.
 */
export function addFocus(registry: FrameRegistry, box: FakeFrame): void {
    const parts = box as FakeFrame & { SetFocus(): void; ClearFocus(): void; HasFocus(): boolean };
    parts.SetText = (text) => {
        box.text = text;
        box.scripts.OnTextChanged?.(box, false);
    };
    parts.SetFocus = () => {
        if (registry.focused === box) return;
        const before = registry.focused as (FakeFrame & { ClearFocus(): void }) | undefined;
        before?.ClearFocus();
        registry.focused = box;
        box.scripts.OnEditFocusGained?.(box);
    };
    parts.ClearFocus = () => {
        if (registry.focused !== box) return;
        registry.focused = undefined;
        box.scripts.OnEditFocusLost?.(box);
    };
    parts.HasFocus = () => registry.focused === box;
}

/** A frame brought in front (Raise) is in front of every frame brought there before it. */
export function addRaise(registry: FrameRegistry, frame: FakeFrame): void {
    (frame as FakeFrame & { Raise(): void }).Raise = () => {
        registry.raiseCount += 1;
        frame.raisedAt = registry.raiseCount;
    };
}

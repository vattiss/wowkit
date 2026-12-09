// The table of looks and the settings window: only one of them is open at a time, and they share one place on the screen.
// The one that opens closes the other and goes where the player last dragged either of them; after a reload of the
// interface both start in the middle again.

/** The middle of a window, in pixels of the screen from its bottom left. */
interface ScreenPoint {
    x: number;
    y: number;
}

export class SharedWindowPlace {
    private readonly windows: Frame[] = [];
    private place: ScreenPoint | undefined;

    addWindow(window: Frame): void {
        if (this.windows.includes(window)) return;
        this.windows.push(window);
        window.HookScript("OnShow", () => this.showAlone(window));
        // Read where it was let go while it is on the screen: a hidden window may not know where it is
        window.HookScript("OnDragStop", () => this.remember(window));
    }

    private showAlone(window: Frame): void {
        for (const other of this.windows) if (other !== window && other.IsShown()) other.Hide();
        if (this.place === undefined) return;
        const scale = window.GetEffectiveScale();
        window.ClearAllPoints();
        window.SetPoint("CENTER", UIParent, "BOTTOMLEFT", this.place.x / scale, this.place.y / scale);
    }

    private remember(window: Frame): void {
        // Not kept by the game for the next session either: after a reload it opens in the middle
        window.SetUserPlaced(false);
        const [x, y] = window.GetCenter();
        if (x === undefined || y === undefined) return;
        const scale = window.GetEffectiveScale();
        this.place = { x: x * scale, y: y * scale };
    }
}

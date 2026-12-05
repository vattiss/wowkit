// The switches of the beta features over their tabs of the table: the proc rows' over the Procs tab (the note and the
// Suggested card under it), the debuff reminders' over the Debuffs tab (which fades the tab while off).
import type { TableTab } from "../settings/settings.interface";
import type { DebuffsSwitch } from "./debuffs-switch";
import type { ProcsNotices } from "./procs-notices";
import type { ProcsSwitch } from "./procs-switch";

export class TabSwitches {
    constructor(
        private readonly procs: ProcsSwitch,
        private readonly debuffs: DebuffsSwitch,
        private readonly notices: ProcsNotices,
    ) {}

    /** The tab's switch at the top of the content, `left` in, this wide; returns where the rows start (0: no switch). */
    draw(content: Frame, tab: TableTab, left: number, width: number): number {
        if (tab === "debuffs") return this.debuffs.draw(content, 0, left, width);
        if (tab !== "procs") return 0;
        return this.notices.draw(content, this.procs.draw(content, 0, left, width), left, width);
    }

    /** What the tab drew under its switch, down to `bottom`, faded while the switch is off (the Debuffs tab). */
    applyFade(content: Frame, tab: TableTab, bottom: number): void {
        if (tab === "debuffs") this.debuffs.applyFade(content, bottom);
    }

    hide(): void {
        this.procs.hide();
        this.notices.hide();
        this.debuffs.hide();
    }
}

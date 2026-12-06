// The switch of the beta feature over its tab of the table: the proc rows' over the Procs tab (the note and the Suggested card
// under it).
import type { TableTab } from "../settings/settings.interface";
import type { ProcsNotices } from "./procs-notices";
import type { ProcsSwitch } from "./procs-switch";

export class TabSwitches {
    constructor(
        private readonly procs: ProcsSwitch,
        private readonly notices: ProcsNotices,
    ) {}

    /** The tab's switch at the top of the content, `left` in, this wide; returns where the rows start (0: no switch). */
    draw(content: Frame, tab: TableTab, left: number, width: number): number {
        if (tab !== "procs") return 0;
        return this.notices.draw(content, this.procs.draw(content, 0, left, width), left, width);
    }

    hide(): void {
        this.procs.hide();
        this.notices.hide();
    }
}

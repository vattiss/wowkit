// When the reminders keep quiet: the policy that Buff Reminder and Rank Reminder share. The facts are the player's, the
// switches (mounted, on a flight path, dead, in town) the player's settings.
import type { PlayerService } from "@wowkit/wow";
import type { AddonSettingsService } from "../settings/settings.interface";

export class IdleService {
    constructor(
        private readonly player: PlayerService,
        private readonly settings: AddonSettingsService,
    ) {}

    /** Nothing is shown while dead, on a taxi or mounted, each as its switch says, or (when asked) resting in town. */
    shouldStayIdle(shouldStayQuietWhenResting: boolean): boolean {
        if (this.isInQuietState()) return true;
        // A town or an inn: nobody fights there
        return shouldStayQuietWhenResting && !this.player.isInCombat() && this.player.isResting();
    }

    /** Dead, on a flight path or mounted, with its switch on (a flight path goes by its own switch, mounted or not). */
    private isInQuietState(): boolean {
        if (this.player.isDead()) return this.settings.get("shouldStayQuietWhenDead");
        if (this.player.isOnTaxi()) return this.settings.get("shouldStayQuietOnTaxi");
        return this.player.isMounted() && this.settings.get("shouldStayQuietWhenMounted");
    }
}

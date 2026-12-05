// Overpower and Revenge in any stance. The game calls them usable only in their own stance, and the client hides the
// combat log, so their openings are found from two other signals:
//   - Overpower: Forever gives the warrior a combo point for the seconds after the target dodged; while it is there,
//     Overpower can be used.
//   - Revenge: the game tells (UNIT_COMBAT) when the player blocks, dodges or parries; Revenge can be used for the
//     seconds after it.
// Casting the spell ends its opening (Overpower's combo point goes; Revenge is forgotten here).
import { OnEvent, OnGameEvent, type EventBus } from "@wowkit/core";
import { isBlockedHit, isReadable, type ClockService, type PlayerService, type PlayerSpellCast, type SpellsService } from "@wowkit/wow";
import { Warrior } from "@wowkit/wow-data";

const PROCS_CHANGED = "procs.changed";

declare module "@wowkit/core/event-bus" {
    interface AppEvents {
        /** An opening of Overpower or Revenge began or ended. */
        [PROCS_CHANGED]: [];
    }
}

/** How long Revenge can be used after a block, a dodge or a parry. */
const REVENGE_SECONDS = 5;
/** What UNIT_COMBAT says of an attack the player blocked, dodged or parried. */
const AVOIDED_ACTIONS = ["BLOCK", "DODGE", "PARRY"];

export class StanceProcsService {
    /** When the opening of Revenge ends. */
    private revengeUntil = 0;
    /** When the opening after each kind of attack avoided ends (BLOCK, DODGE, PARRY), for the proc rules; any class. */
    private readonly avoidedUntil = new LuaMap<string, number>();

    constructor(
        private readonly player: PlayerService,
        private readonly spells: SpellsService,
        private readonly clock: ClockService,
        private readonly bus: EventBus,
    ) {}

    /** The player blocked (fully or partly), dodged or parried. */
    @OnGameEvent("UNIT_COMBAT")
    noteCombat(unit: UnitToken, action: string, flagText: string): void {
        if (unit !== "player") return;
        const avoided =
            isReadable(action) && AVOIDED_ACTIONS.includes(action) ? action : isBlockedHit(action, flagText) ? "BLOCK" : undefined;
        if (avoided === undefined) return;
        const until = this.clock.getCurrentTime() + REVENGE_SECONDS;
        this.avoidedUntil.set(avoided, until);
        // Only the warrior's opening asks for a tick at once, as before the rules; the others wait for the next one
        if (!this.isWarrior()) return;
        this.revengeUntil = until;
        this.bus.emit(PROCS_CHANGED);
    }

    /** The combo point of Overpower came or went. */
    @OnGameEvent("UNIT_POWER_UPDATE")
    noteComboPoints(unit: UnitToken, powerType: string): void {
        if (unit === "player" && powerType === "COMBO_POINTS" && this.isWarrior()) this.bus.emit(PROCS_CHANGED);
    }

    @OnEvent("player.spell-cast")
    noteCast(cast: PlayerSpellCast): void {
        if (cast.spellId === undefined || !this.isNamed(cast.spellId, Warrior.Revenge)) return;
        this.revengeUntil = 0;
        for (const [avoided] of this.avoidedUntil) this.avoidedUntil.delete(avoided);
    }

    /** Is the spell Overpower or Revenge, with its opening up, whatever the stance? */
    isOpen(spellId: number): boolean {
        if (!this.isWarrior()) return false;
        if (this.isNamed(spellId, Warrior.Overpower)) return (this.player.readComboPoints() ?? 0) > 0;
        if (this.isNamed(spellId, Warrior.Revenge)) return this.clock.getCurrentTime() < this.revengeUntil;
        return false;
    }

    /** Did the player block, dodge or parry ("BLOCK", "DODGE", "PARRY") in the last few seconds? Revenge cast forgets it. */
    isAfterAvoided(avoided: string): boolean {
        return this.clock.getCurrentTime() < (this.avoidedUntil.get(avoided) ?? 0);
    }

    /** Did the target dodge the warrior: Forever's combo point for Overpower is there? */
    hasTargetDodged(): boolean {
        return this.isWarrior() && (this.player.readComboPoints() ?? 0) > 0;
    }

    /** Has the spell the name of this one (any rank)? */
    private isNamed(spellId: number, listId: number): boolean {
        const name = this.spells.getSpellLabel(spellId);
        return name !== undefined && name === this.spells.getSpellLabel(listId);
    }

    private isWarrior(): boolean {
        return this.player.getClassToken() === "WARRIOR";
    }
}

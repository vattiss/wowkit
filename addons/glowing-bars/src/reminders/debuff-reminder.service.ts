// The debuffs of the Debuffs tab (beta), the class's own and those the player added by their ID (Serpent Sting, Hunter's
// Mark): with a living enemy targeted, in the spell's range (a shout has none: it reaches it anywhere) and the spell
// castable, a debuff's button glows while the enemy lacks the player's own debuff of it, or all its stacks (Sunder Armor),
// or it is about to run out (its row's Before); stacks other players added count where the game shows them. Its When says when that may show: with an enemy targeted by default. Where
// the game shows the target's debuffs, they are read; where it hides them (in a fight), the debuff is foreseen from the
// player's casts (DebuffMemoryService).
import { OnGameEvent } from "@wowkit/core";
import {
    type ActionBarsService,
    type AuraEntry,
    type AuraSecrecyService,
    type AurasService,
    type ClockService,
    type PlayerService,
    type SpellDetailsService,
    type SpellsService,
    buildNameKey,
    isSameName,
} from "@wowkit/wow";
import type { DebuffMemoryService } from "../character/debuff-memory.service";
import type { AddedSpellsService } from "../glows/added-spells.service";
import type { AddonSettingsService } from "../settings/settings.interface";
import type { StyleService } from "../settings/style.service";
import { isAboutToExpire } from "./weapon/weapon-reactions";
import { buildDebuffSwitchKey, listDebuffs, type DebuffEntry } from "./debuffs.constants";

export class DebuffReminderService {
    private styles: StyleService | undefined;
    /** The debuffs to cast at this tick: the same list each time. */
    private readonly found: number[] = [];

    constructor(
        private readonly addedSpells: AddedSpellsService,
        private readonly spells: SpellsService,
        private readonly actionBars: ActionBarsService,
        private readonly auras: AurasService,
        private readonly secrecy: AuraSecrecyService,
        private readonly player: PlayerService,
        private readonly clock: ClockService,
        private readonly settings: AddonSettingsService,
        private readonly memory: DebuffMemoryService,
        private readonly spellDetails: SpellDetailsService,
    ) {}

    /** The looks of the rows: how long before a debuff runs out it is asked for (its Before). */
    useLooks(styles: StyleService): void {
        this.styles = styles;
    }

    /** A new target: the debuffs read a moment ago were another enemy's. */
    @OnGameEvent("PLAYER_TARGET_CHANGED")
    wipeTargetScan(): void {
        this.auras.wipeAuraScan("target");
    }

    /**
     * The debuffs (the class's and the added ones), learned, switched on and on a button, that the living enemy targeted
     * lacks; none while the Debuffs tab's switch (beta) is off.
     */
    findMissingDebuffs(): number[] {
        const found = this.found;
        for (let index = found.length; index > 0; index--) found.pop();
        if (!this.settings.get("shouldUseDebuffs") || !this.settings.get("isMissingDebuffEnabled")) return found;
        const debuffs = listDebuffs(this.player.getClassToken(), this.addedSpells);
        if (debuffs.length === 0) return found;
        // A dead enemy's debuffs went with it
        if (this.player.hasTarget() && !this.player.hasLivingTarget()) this.memory.forgetTarget();
        if (!this.player.hasEnemyTarget()) return found;
        const shown = this.readShownDebuffs();
        for (const debuff of debuffs) {
            const learned = this.findShownDebuff(debuff);
            if (learned !== undefined && this.isMissing(learned, shown)) found.push(learned);
        }
        return found;
    }

    /**
     * The debuff's spell as learned, if it is switched on, on a button, and can be cast at the target now: in its range (the
     * game must say so: no answer is no) and usable (mana, no silence); else undefined.
     */
    private findShownDebuff(debuff: DebuffEntry): number | undefined {
        const learned = this.spells.resolve(debuff.spellId);
        if (learned === undefined || this.settings.get("enabledSpells")[buildDebuffSwitchKey(debuff.switchId)] === false) return undefined;
        if (!this.actionBars.isOnBars(learned) || !this.isInReach(learned)) return undefined;
        return this.spellDetails.readUsability(learned).isUsable === true ? learned : undefined;
    }

    /**
     * Is the target in the spell's range: the game must say so (no answer is no). A spell with no range of its own (a shout,
     * around the player) has no answer: it reaches the target wherever it stands.
     */
    private isInReach(spellId: number): boolean {
        const isTargetInRange = this.spellDetails.isInRange(spellId, "target");
        return isTargetInRange === true || (isTargetInRange === undefined && !this.spellDetails.hasOwnRange(spellId));
    }

    /** The player's debuffs on the target as the game shows them; undefined when it hides them (in a fight none proves nothing). */
    private readShownDebuffs(): AuraEntry[] | undefined {
        const scan = this.auras.scanAuras("target", "HARMFUL|PLAYER");
        if (scan.isUnreadable || (scan.auras.length === 0 && this.player.isInCombat())) return undefined;
        return scan.auras;
    }

    /** Every debuff on the target, anyone's, as the game shows them; undefined when it hides any. */
    private readAnyonesDebuffs(): AuraEntry[] | undefined {
        const scan = this.auras.scanAuras("target", "HARMFUL");
        return scan.isUnreadable ? undefined : scan.auras;
    }

    /**
     * What the game shows of the debuff on the target: its length, time left and stacks, or none. The player's own aura; for
     * one that stacks, anyone's (every warrior's Sunder Armor adds to the same stacks).
     */
    private noteShownAura(key: string, spellId: number, name: string, shown: AuraEntry[]): void {
        const isShared = this.memory.findWantedStacks(name) > 1;
        const counted = (isShared ? this.readAnyonesDebuffs() : undefined) ?? shown;
        const aura = counted.find(
            (entry) => (isShared || entry.caster !== "other") && (entry.spellId === spellId || isSameName(entry.name, name)),
        );
        if (aura?.duration !== undefined) this.memory.recordSeconds(key, aura.duration);
        this.memory.updateEnd(key, aura?.remain, aura?.stacks);
    }

    /** Is the debuff of this spell missing on the target, or about to run out? What the game shows corrects what was foreseen. */
    private isMissing(spellId: number, shown: AuraEntry[] | undefined): boolean {
        const name = this.spells.getSpellName(spellId);
        if (name === undefined || name === "") return false;
        const key = buildNameKey(name);
        if (shown !== undefined && !this.secrecy.isAuraSecret(spellId)) this.noteShownAura(key, spellId, name, shown);
        const end = this.memory.findEnd(key);
        const now = this.clock.getCurrentTime();
        if (end === undefined || end <= now) return true;
        // One that stacks glows until it has them all (Sunder Armor at 5)
        if (this.memory.findStacks(key) < this.memory.findWantedStacks(name)) return true;
        return isAboutToExpire(end - now, this.styles?.findBefore("missingDebuff", spellId) ?? 0);
    }
}

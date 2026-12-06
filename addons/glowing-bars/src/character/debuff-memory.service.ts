// The player's debuffs on the enemies, foreseen from the casts: in a fight the game keeps a target's debuffs from addon
// code, so a cast of an added debuff at the enemy targeted is taken to put it on that enemy for as long as it lasts. Each
// enemy is kept apart by its GUID, so one targeted again still has its debuff; one that dies loses them. How long a debuff
// lasts is learned from its aura whenever the game shows it (kept per character), else taken from a short list; with
// neither, a cast counts until the target changes. Where the game shows the aura, the aura is the truth. A debuff that
// stacks (Sunder Armor) counts its stacks too: each cast adds one and starts its time over; it runs out, they are gone.
// A cast aimed at the target (not a shout around the player) that the target dodged, parried or was missed by, as the game
// tells of the target (UNIT_COMBAT) at the moment of the cast, put nothing on it. The list's lengths grow with the
// player's talents (Improved Shadow Word: Pain); a talent change forgets the learned ones.
import { OnEvent, OnGameEvent } from "@wowkit/core";
import {
    type ClockService,
    type PlayerService,
    type PlayerSpellCast,
    type SpellDetailsService,
    type SpellsService,
    type UnitsService,
    buildNameKey,
    hasKnownExpiry,
    isReadable,
    isSameName,
    readTalentRank,
} from "@wowkit/wow";
import type { AddedSpellsService } from "../glows/added-spells.service";
import { DEBUFF_SECONDS, DEBUFF_STACKS, DEBUFF_TALENTS, listDebuffs } from "../reminders/debuffs.constants";
import type { AddonSettingsService } from "../settings/settings.interface";

/** The end of a debuff whose length is not known: it counts until the target changes. */
const UNTIL_TARGET_CHANGES = math.huge;
/** How near a cast the target must avoid an attack for the cast to count as avoided: seconds, before or after it. */
const AVOID_WINDOW = 0.3;
/** What UNIT_COMBAT says of an attack the target avoided. */
const AVOIDED_ACTIONS = ["MISS", "DODGE", "PARRY", "RESIST", "IMMUNE", "EVADE"];
/** The talent events of a login or a loading screen come within this many seconds of it: they change nothing. */
const LOGIN_SETTLE = 10;

/** A debuff on an enemy: when it runs out, and how many stacks it has. */
interface DebuffOn {
    end: number;
    stacks: number;
}

/** The last aimed cast counted: what the debuff was before it, to undo it should the target turn out to have avoided it. */
interface CountedCast {
    targetKey: string;
    key: string;
    before: DebuffOn | undefined;
    at: number;
}

/** Has the map no entry at all? */
function isEmptyMap<K extends AnyNotNil, V>(map: LuaMap<K, V>): boolean {
    for (const [_key] of map) return false;
    return true;
}

export class DebuffMemoryService {
    /** When the debuffs cast on each enemy run out: by the enemy's GUID, then by the debuff's name key. */
    private readonly ends = new LuaMap<string, LuaMap<string, DebuffOn>>();
    /** Goes up with each new target: an enemy whose GUID the game hides is told apart by it. */
    private targetCount = 0;
    private lastCast: CountedCast | undefined;
    /** When the target last avoided an attack. */
    private avoidedAt = -math.huge;
    private settlesAt = 0;

    constructor(
        private readonly addedSpells: AddedSpellsService,
        private readonly spells: SpellsService,
        private readonly player: PlayerService,
        private readonly units: UnitsService,
        private readonly clock: ClockService,
        private readonly settings: AddonSettingsService,
        private readonly spellDetails: SpellDetailsService,
    ) {}

    /** The target dodged, parried, resisted or was missed: a cast counted a moment ago put nothing on it. */
    @OnGameEvent("UNIT_COMBAT")
    noteTargetCombat(unit: UnitToken, action: string): void {
        if (unit !== "target" || !isReadable(action) || !AVOIDED_ACTIONS.includes(action)) return;
        const now = this.clock.getCurrentTime();
        this.avoidedAt = now;
        const cast = this.lastCast;
        if (cast === undefined || now - cast.at > AVOID_WINDOW) return;
        this.lastCast = undefined;
        const ends = this.ends.get(cast.targetKey);
        if (cast.before !== undefined) ends?.set(cast.key, cast.before);
        else ends?.delete(cast.key);
    }

    /** The world is entered (a login, a reload, a loading screen): the talent events that come with it change nothing. */
    @OnGameEvent("PLAYER_ENTERING_WORLD")
    noteWorldEntered(): void {
        this.settlesAt = this.clock.getCurrentTime() + LOGIN_SETTLE;
    }

    /** The talents changed: a talent may change a debuff's length, which is learned again. */
    @OnGameEvent("PLAYER_TALENT_UPDATE", "CHARACTER_POINTS_CHANGED", "ACTIVE_TALENT_GROUP_CHANGED")
    forgetLearnedSeconds(): void {
        if (this.clock.getCurrentTime() < this.settlesAt) return;
        if (next(this.settings.get("debuffDurations"))[0] !== undefined) this.settings.change("debuffDurations", {});
    }

    /** A cast of an added debuff with an enemy targeted: its debuff is on that enemy from now, for as long as it lasts. */
    @OnEvent("player.spell-cast")
    noteCast(cast: PlayerSpellCast): void {
        const spellId = cast.spellId;
        if (spellId === undefined || !this.settings.get("isMissingDebuffEnabled") || !this.player.hasEnemyTarget()) return;
        const name = this.spells.getSpellName(spellId) ?? cast.spellName;
        if (name === undefined || name === "") return;
        const isListed = listDebuffs(this.player.getClassToken(), this.addedSpells).some(
            (debuff) => debuff.spellId === spellId || isSameName(this.spells.getSpellName(debuff.spellId), name),
        );
        if (isListed) this.countCast(spellId, name);
    }

    /** The cast's debuff is on the target from now, one stack more; not if the target avoided it the moment before. */
    private countCast(spellId: number, name: string): void {
        const now = this.clock.getCurrentTime();
        // A shout reaches all around: another's attack the target avoided says nothing of it
        const isAimed = this.spellDetails.hasOwnRange(spellId);
        if (isAimed && now - this.avoidedAt <= AVOID_WINDOW) return;
        const key = buildNameKey(name);
        const targetKey = this.findTargetKey();
        const before = this.ends.get(targetKey)?.get(key);
        const seconds = this.findSeconds(key, name, spellId);
        // One more stack on the one still there; a first one on none
        const stacks = math.min(this.findStacks(key) + 1, this.findWantedStacks(name));
        this.changeEnd(key, seconds === undefined ? UNTIL_TARGET_CHANGES : now + seconds, stacks);
        this.lastCast = isAimed ? { targetKey, key, before, at: now } : undefined;
    }

    /** A new target: the debuffs of unknown length are no longer counted, and those run out are forgotten. */
    @OnGameEvent("PLAYER_TARGET_CHANGED")
    noteTargetChange(): void {
        this.targetCount += 1;
        const now = this.clock.getCurrentTime();
        for (const [guid, ends] of this.ends) {
            for (const [key, on] of ends) if (on.end === UNTIL_TARGET_CHANGES || on.end <= now) ends.delete(key);
            if (isEmptyMap(ends)) this.ends.delete(guid);
        }
    }

    /** When the debuff (by its name key) runs out on the target, as remembered; undefined when none is. */
    findEnd(key: string): number | undefined {
        return this.ends.get(this.findTargetKey())?.get(key)?.end;
    }

    /** How many stacks of the debuff (by its name key) the target has, as remembered: none once it ran out. */
    findStacks(key: string): number {
        const on = this.ends.get(this.findTargetKey())?.get(key);
        return on !== undefined && on.end > this.clock.getCurrentTime() ? on.stacks : 0;
    }

    /** How many stacks a debuff glows until: the list's for one that stacks (Sunder Armor, 5), else 1. */
    findWantedStacks(name: string): number {
        return DEBUFF_STACKS.find(([listId]) => isSameName(this.spells.getSpellName(listId), name))?.[1] ?? 1;
    }

    /** The game shows the target's debuffs: this one has `remain` seconds left and these stacks, or is not there (undefined). */
    updateEnd(key: string, remain: number | undefined, stacks = 1): void {
        if (remain === undefined) {
            this.ends.get(this.findTargetKey())?.delete(key);
            return;
        }
        this.changeEnd(key, hasKnownExpiry(remain) ? this.clock.getCurrentTime() + remain : UNTIL_TARGET_CHANGES, stacks);
    }

    /** The target died: its debuffs went with it. */
    forgetTarget(): void {
        this.ends.delete(this.findTargetKey());
    }

    /** The length of the player's own aura of the debuff, as the game shows it: kept, so the casts in a fight follow it. */
    recordSeconds(key: string, duration: number): void {
        const seconds = math.floor(duration + 0.5);
        const durations = this.settings.get("debuffDurations");
        if (seconds <= 0 || durations[key] === seconds) return;
        this.settings.change("debuffDurations", { ...durations, [key]: seconds });
    }

    /** How long the debuff lasts: as learned from its aura, else as the list says with the talents; undefined when neither knows. */
    private findSeconds(key: string, name: string, spellId: number): number | undefined {
        const learned = this.settings.get("debuffDurations")[key];
        if (learned !== undefined) return learned;
        const listed = DEBUFF_SECONDS.find(([listId]) => isSameName(this.spells.getSpellName(listId), name))?.[1];
        if (listed === undefined) return undefined;
        let added = 0;
        for (const [listId, talentId, perRank] of DEBUFF_TALENTS)
            if (isSameName(this.spells.getSpellName(listId), name)) added += readTalentRank(talentId) * perRank;
        return this.findRankSeconds(listed, spellId) + added;
    }

    /** The listed length of the rank cast: its own, the last one's past the list, the first's when the rank is not told. */
    private findRankSeconds(listed: number | number[], spellId: number): number {
        if (typeof listed === "number") return listed;
        const rank = this.spells.getSpellRank(spellId) ?? 1;
        return listed[math.min(rank, listed.length) - 1] ?? listed[0]!;
    }

    private changeEnd(key: string, end: number, stacks: number): void {
        const targetKey = this.findTargetKey();
        let ends = this.ends.get(targetKey);
        if (ends === undefined) {
            ends = new LuaMap<string, DebuffOn>();
            this.ends.set(targetKey, ends);
        }
        ends.set(key, { end, stacks });
    }

    /** The target by its GUID; one the game hides it of counts as the same only until the target changes. */
    private findTargetKey(): string {
        return this.units.getGuid("target") ?? `hidden:${this.targetCount}`;
    }
}

// Spell cooldowns. The client often hides them in combat, so a cooldown read while it was readable is remembered, and a
// successful cast starts the spell's base cooldown, which runs out on its own. A few cooldowns start with the cast of another
// spell (Swift Judgement with the next Judgement): until then the spell is not ready, whatever the client says. While the
// client hides them, the spell's icon in the Cooldown Manager says first. The ranks of a spell in the spellbook share one
// cooldown: the cast of Fade's top rank starts the cooldown asked about by its first. An item's spell of the same name is
// not in the spellbook, and keeps its own.
import { OnEvent, OnGameEvent } from "@wowkit/core";
import {
    type ClockService,
    type CooldownRead,
    type CooldownsService,
    type CooldownViewerService,
    type PlayerSpellCast,
    type SpellsService,
    findButtonKeyItem,
} from "@wowkit/wow";
import type { AddonSettingsService } from "../settings/settings.interface";
import { COOLDOWN_STARTED_BY } from "./glow-cues.constants";

/** A cooldown this short is the global cooldown, which never takes a spell out of the picture. */
const GLOBAL_COOLDOWN = 1.51;
/** A short lockout by something else the player does (a wand's shots lock the items for a moment) lasts no longer than this. */
const LONGEST_LOCKOUT = 5;
/** A spell with a base cooldown this long never has one of its own as short as a lockout, whatever the talents. */
const LONG_COOLDOWN = 30;
/** A cooldown read that is not the spell's own: it is ready. */
const NOT_RUNNING: CooldownRead = { remain: 0, duration: 0, isHidden: false };
/** Under this many seconds a cooldown counts as over. */
export const READY_MARGIN = 0.2;
/** What a cooldown that waits for another spell's cast has left: it is not ready until then. */
const WAITING = math.huge;
/** Right after a cast the client may not show the new cooldown yet; a readable "ready" is not believed for this long. */
const CAST_GRACE = 1;
/** A cooldown that began this close to the player's cast of the spell is that cast's. */
const CAST_MATCH = 1;
/** After entering the world, the talent events of the loading itself forget nothing for this long. */
const LOGIN_SETTLE = 10;
/** What a cooldown the icon says is running has left when nobody knows its end: enough not to be ready. */
const STILL_RUNNING = 1;
/** The icon may go out this much after the end the addon counted; one that runs on longer has another end than it thought. */
const ICON_LAG = 1;

export class CooldownTrackerService {
    /** Spell ID -> when the tracked cooldown ends. */
    private readonly endsAt = new LuaMap<number, number>();
    /**
     * Spell ID -> the cooldown's length as last read from the client, in this session: forgotten at a change of form. The
     * settings keep each length too, for every form (see findKnownLength and startCooldown).
     */
    private readonly knownLength = new LuaMap<number, number>();
    /** Until when the talent events are those of the loading: they forget no length. */
    private settlesAt = math.huge;
    /** Spell ID -> when the player last cast it. */
    private readonly castAt = new LuaMap<number, number>();
    /** Spells cast whose cooldown waits for the cast of another spell (COOLDOWN_STARTED_BY). */
    private readonly waiting = new LuaSet<number>();
    /** Spell ID -> does it have a cooldown in the current form (Faerie Fire only in Bear Form), kept until the form changes. */
    private readonly hasCooldownById = new LuaMap<number, boolean>();

    constructor(
        private readonly spells: SpellsService,
        private readonly cooldowns: CooldownsService,
        private readonly clock: ClockService,
        private readonly viewer: CooldownViewerService,
        private readonly settings: AddonSettingsService,
    ) {}

    /** Seconds left on the spell's own cooldown (the global cooldown ignored); 0 when it is ready or nobody knows. */
    getRemaining(spellId: number): number {
        const id = this.findListedId(spellId);
        if (this.waiting.has(id)) return WAITING;
        const read = this.readOwnCooldown(id);
        const now = this.clock.getCurrentTime();
        if (!read.isHidden) {
            if (read.duration > GLOBAL_COOLDOWN && this.isFromOwnCast(id, now, read)) this.noteLength(id, read.duration);
            // A cooldown read while readable still counts when the next reads are hidden (in combat)
            if (read.remain > READY_MARGIN) {
                this.endsAt.set(id, now + read.remain);
                return read.remain;
            }
            if (now - (this.castAt.get(id) ?? -CAST_GRACE) > CAST_GRACE) {
                this.endsAt.delete(id);
                return 0;
            }
        }
        const fromIcon = read.isHidden ? this.readCooldownIcon(id, now) : undefined;
        if (fromIcon !== undefined) return fromIcon;
        const endsAt = this.endsAt.get(id);
        if (endsAt === undefined) return 0;
        if (endsAt <= now) {
            this.endsAt.delete(id);
            return 0;
        }
        return endsAt - now;
    }

    /**
     * The cooldown the client shows, a short lockout by something else left out as the global cooldown is: the Hearthstone did
     * not just come back as the lockout of a wand's shot ends (issue #125).
     */
    private readOwnCooldown(id: number): CooldownRead {
        const read = this.cooldowns.readCooldown(id);
        if (read.isHidden || read.duration <= GLOBAL_COOLDOWN || read.duration > LONGEST_LOCKOUT) return read;
        // An item's key (a proc row on it) is an item too
        const isItem = findButtonKeyItem(id) !== undefined || this.hasItemCooldown(id);
        return isItem || this.cooldowns.getBaseCooldown(id) >= LONG_COOLDOWN ? NOT_RUNNING : read;
    }

    /**
     * Does the running cooldown end within these seconds, for a reminder that starts early? By its known end alone: what
     * getRemaining says of one only its icon tells of is no time (STILL_RUNNING). One just past its end while its icon still
     * runs counts as ending, so a reminder that started stays. One whose end nobody knows does not, nor one that runs on past
     * the end the addon thought it had: its reminder comes as its icon goes out. Nor does one no longer than
     * these seconds as a whole (a Before of the type on a short cooldown): it would count as ending from its cast on, and
     * its reminder never start again.
     */
    isEndingWithin(spellId: number, seconds: number): boolean {
        if (seconds <= 0) return false;
        const id = this.findListedId(spellId);
        const endsAt = this.endsAt.get(id);
        if (endsAt === undefined || endsAt - (this.castAt.get(id) ?? 0) <= seconds) return false;
        const left = endsAt - this.clock.getCurrentTime();
        return left <= seconds && left > -ICON_LAG;
    }

    /** Is the cooldown of an item the player has (a trinket whose use this spell is)? */
    hasItemCooldown(spellId: number): boolean {
        return this.cooldowns.findUseItem(spellId) !== undefined;
    }

    /** What the spell's icon in the Cooldown Manager says it has left; undefined when it has no say. */
    private readCooldownIcon(id: number, now: number): number | undefined {
        const name = this.spells.getSpellName(id);
        const isOnCooldown = name !== undefined ? this.viewer.isSpellOnCooldown(name) : undefined;
        if (isOnCooldown === true) return math.max((this.endsAt.get(id) ?? now) - now, STILL_RUNNING);
        if (isOnCooldown === undefined || now - (this.castAt.get(id) ?? -CAST_GRACE) <= CAST_GRACE) return undefined;
        this.endsAt.delete(id);
        return 0;
    }

    /**
     * A new form or stance: a cooldown may be another one in it (Faerie Fire has one only in Bear Form on Forever), so the
     * lengths are learned again. The cooldowns that run go on.
     */
    @OnGameEvent("UPDATE_SHAPESHIFT_FORM")
    forgetLengths(): void {
        for (const [id] of this.knownLength) this.knownLength.delete(id);
        for (const [id] of this.hasCooldownById) this.hasCooldownById.delete(id);
    }

    /** The world is entered (a login, a reload, a loading screen): the talent events that come with it change nothing. */
    @OnGameEvent("PLAYER_ENTERING_WORLD")
    noteWorldEntered(): void {
        this.settlesAt = this.clock.getCurrentTime() + LOGIN_SETTLE;
    }

    /** The talents changed (spent, reset, another spec): a talent may change a cooldown's length, which is read again. */
    @OnGameEvent("PLAYER_TALENT_UPDATE", "CHARACTER_POINTS_CHANGED", "ACTIVE_TALENT_GROUP_CHANGED")
    forgetLearnedLengths(): void {
        if (this.clock.getCurrentTime() < this.settlesAt) return;
        for (const [id] of this.knownLength) this.knownLength.delete(id);
        if (next(this.settings.get("cooldownLengths"))[0] !== undefined) this.settings.change("cooldownLengths", {});
    }

    /** Does the spell have a cooldown now, in this form? A trinket's use spell has its item's. */
    hasCooldownNow(spellId: number): boolean {
        const id = this.findListedId(spellId);
        let hasCooldown = this.hasCooldownById.get(id);
        if (hasCooldown === undefined) {
            hasCooldown = this.cooldowns.getBaseCooldown(id) > 0 || this.cooldowns.findUseItem(id) !== undefined;
            this.hasCooldownById.set(id, hasCooldown);
        }
        return hasCooldown;
    }

    /** The player cast the spell: its cooldown starts now (or waits for another spell), and so does that of a spell that waited for it. */
    @OnEvent("player.spell-cast")
    noteSpellCast(cast: PlayerSpellCast): void {
        if (cast.spellId === undefined) return;
        // The ID of what was cast, not one found by its name: an item's spell of the same name stays apart
        const id = this.findRanksId(cast.spellId);
        const now = this.clock.getCurrentTime();
        const started: number[] = [];
        for (const waitingId of this.waiting) if (this.isStartedBy(waitingId, id)) started.push(waitingId);
        for (const waitingId of started) {
            this.waiting.delete(waitingId);
            this.startCooldown(waitingId, now);
        }
        this.castAt.set(id, now);
        if (COOLDOWN_STARTED_BY.some(([spellId]) => this.findListedId(spellId) === id)) {
            this.waiting.add(id);
            this.endsAt.delete(id);
        } else {
            this.startCooldown(id, now);
        }
    }

    /**
     * A cast starts the cooldown it was read to have (talents shorten it), else the spell's base one. A spell with no base
     * cooldown in this form (Faerie Fire out of Bear Form) goes by a length read in it alone (an item's use), none kept.
     */
    private startCooldown(id: number, now: number): void {
        const base = this.cooldowns.getBaseCooldown(id);
        const seconds = base > 0 ? (this.findKnownLength(id) ?? base) : (this.knownLength.get(id) ?? 0);
        if (seconds > GLOBAL_COOLDOWN) this.endsAt.set(id, now + seconds);
    }

    /** The length of the spell's cooldown, as last read from the client (in this session or one before). */
    private findKnownLength(id: number): number | undefined {
        return this.knownLength.get(id) ?? this.settings.get("cooldownLengths")[string.format("%d", id)];
    }

    /**
     * Did the cooldown begin at the player's cast of the spell? Only then is its length the spell's own: one running since
     * before the login, or begun by another spell's (a lockout two spells or items share), may be shorter.
     */
    private isFromOwnCast(id: number, now: number, read: { remain: number; duration: number }): boolean {
        const castAt = this.castAt.get(id);
        return castAt !== undefined && read.remain > 0 && math.abs(now - (read.duration - read.remain) - castAt) < CAST_MATCH;
    }

    /** A length read from the client, kept for the next casts in a fight, also after a /reload. */
    private noteLength(id: number, duration: number): void {
        const seconds = math.floor(duration * 10 + 0.5) / 10;
        if (this.knownLength.get(id) === seconds) return;
        this.knownLength.set(id, seconds);
        const key = string.format("%d", id);
        const saved = this.settings.get("cooldownLengths");
        if (saved[key] !== seconds) this.settings.change("cooldownLengths", { ...saved, [key]: seconds });
    }

    /** The ID a cooldown is kept under: the lowest of the spellbook ranks the spell is one of, else its own. */
    private findRanksId(spellId: number): number {
        const ranks = this.spells.listRanks(spellId);
        if (!ranks.includes(spellId)) return spellId;
        let lowest = spellId;
        for (const rank of ranks) if (rank < lowest) lowest = rank;
        return lowest;
    }

    /** The ID a spell of a list is kept under. */
    private findListedId(spellId: number): number {
        return this.findRanksId(this.spells.resolveOrSame(spellId));
    }

    /** Does the cast of `castId` start the cooldown of `waitingId`? */
    private isStartedBy(waitingId: number, castId: number): boolean {
        return COOLDOWN_STARTED_BY.some(
            ([spellId, startedBy]) =>
                this.findListedId(spellId) === waitingId && startedBy.some((starter) => this.findListedId(starter) === castId),
        );
    }
}

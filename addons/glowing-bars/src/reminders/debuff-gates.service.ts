// The debuffs short of their stacks in a fight (Sunder Armor under 5), where the game keeps the number secret: their icon in
// Blizzard's Cooldown Manager has it, and a gate the game drives lets the glow through only below the stacks (see
// glow-gate.utils). The Debuffs tab's reminder hands them here (DebuffReminderService); each glows with its row's look, where
// nothing that needs to know when the glow starts (sound, repeat, glow time) can follow it. A glow that cannot be kept dark
// at the stacks goes out: never a glow by a guess.
import { Interval } from "@wowkit/core";
import {
    applyGateMask,
    createGlowGate,
    setGateThreshold,
    setGateValue,
    tryCall,
    type ActionBarsService,
    type BarKeysService,
    type BuffStacks,
    type ButtonGlow,
    type CooldownViewerService,
    type GlowGate,
    type GlowService,
    type PlayerService,
    type SpellsService,
} from "@wowkit/wow";
import type { IdleService } from "../character/idle.service";
import { findGlowTargets, isBarAllowed } from "../glows/glow-place";
import type { AddonSettingsService, Style } from "../settings/settings.interface";
import type { StyleService } from "../settings/style.service";
import { createWhenState, isTalentTreeOn, readWhenState } from "../tick/when-state";
import type { DebuffReminderService } from "./debuff-reminder.service";

/** A debuff's glow: the glow of its animation and place (its kind), and its one spell in a list kept for it. */
interface DebuffGlow {
    glow: ButtonGlow;
    kind: string;
    spellIds: number[];
}

export class DebuffGatesService {
    /** Each debuff's glow, by its spell. */
    private readonly glows = new LuaMap<number, DebuffGlow>();
    private readonly litIds = new LuaSet<number>();
    /** The gate of each frame of the glows: kept, as the frames are. */
    private readonly gates = new LuaMap<Frame, GlowGate>();
    private readonly whenState = createWhenState();

    constructor(
        private readonly debuffs: DebuffReminderService,
        private readonly player: PlayerService,
        private readonly spells: SpellsService,
        private readonly actionBars: ActionBarsService,
        private readonly glowService: GlowService,
        private readonly viewer: CooldownViewerService,
        private readonly styles: StyleService,
        private readonly settings: AddonSettingsService,
        private readonly idle: IdleService,
        private readonly barKeys: BarKeysService,
    ) {}

    /** The stacks change with each cast: asked again and again (nothing to do while no debuff is handed here). */
    @Interval(200)
    updateGlows(): void {
        for (const id of this.litIds) this.litIds.delete(id);
        if (!this.settings.get("isDisabled") && !this.idle.shouldStayIdle(false)) {
            // An error leaves the debuff's glow unlit: it goes out below
            for (const spellId of this.debuffs.listGated()) tryCall(() => this.showDebuff(spellId));
        }
        for (const [id, debuffGlow] of this.glows) if (!this.litIds.has(id)) debuffGlow.glow.clear();
    }

    /** Lights the debuff's glow, let through by the gate below its stacks, while its row may show now. */
    private showDebuff(spellId: number): void {
        const name = this.spells.getSpellName(spellId);
        const stacks = name !== undefined ? this.viewer.readBuffStacks(name) : undefined;
        if (name === undefined || stacks === undefined || !stacks.isSecret) return;
        const style = this.styles.getStyle("missingDebuff", spellId);
        if (!readWhenState(this.player, this.whenState)[style.when] || !isTalentTreeOn(this.player, style.talentTree)) return;
        const debuffGlow = this.takeGlow(spellId, style);
        debuffGlow.spellIds[0] = spellId;
        debuffGlow.glow.show(debuffGlow.spellIds, style.color);
        if (this.applyGates(debuffGlow.glow, stacks, this.debuffs.findWantedStacks(name))) this.litIds.add(spellId);
    }

    /** Each lit frame of the glow gets the gate that lets it through below the stacks; false when a frame cannot take it. */
    private applyGates(glow: ButtonGlow, stacks: BuffStacks, wanted: number): boolean {
        let isSafe = true;
        glow.applyToFrames((frame) => {
            // Kept before its mask is tried: a frame the mask fails on keeps its one gate, never one made again each time
            const gate = this.gates.get(frame) ?? createGlowGate(frame, wanted, true);
            if (gate !== undefined) this.gates.set(frame, gate);
            if (gate !== undefined && gate.threshold !== wanted) setGateThreshold(gate, wanted);
            if (gate === undefined || !applyGateMask(gate, frame)) {
                isSafe = false;
                return;
            }
            setGateValue(gate, stacks.count);
        });
        return isSafe;
    }

    /** The glow of this debuff in its look's animation and place (its Glow on): one made for another goes out. */
    private takeGlow(spellId: number, style: Style): DebuffGlow {
        const kind = `${style.animation}:${style.glowOn ?? "both"}`;
        const kept = this.glows.get(spellId);
        if (kept !== undefined && kept.kind === kind) return kept;
        kept?.glow.clear();
        const { isOnBars, extraTargets } = findGlowTargets(style.glowOn);
        const isShown = (button: ActionButton) => isOnBars && isBarAllowed(this.settings, this.actionBars, this.barKeys, button);
        const glow = this.glowService.createButtonGlow(`debuffGate:${spellId}:${kind}`, style.animation, isShown, extraTargets);
        const debuffGlow = { glow, kind, spellIds: [] };
        this.glows.set(spellId, debuffGlow);
        return debuffGlow;
    }
}

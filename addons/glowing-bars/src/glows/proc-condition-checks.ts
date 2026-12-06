// What each readable condition of a proc row says of a spell now (see proc-rows-evaluate.ts): holds, does not, or the game
// does not tell (undefined). One check a condition type, in a table; the conditions only the game decides in a fight
// (HIDDEN_TYPES) have none here.
import type { AurasService, CooldownViewerService, PlayerService, SpellDetailsService, SpellsService, UnitsService } from "@wowkit/wow";
import type { BuffStateService } from "../character/buff-state.service";
import { READY_MARGIN, type CooldownTrackerService } from "./cooldown-tracker.service";
import { GROUP_ROLE_TOKENS } from "./proc-rules.constants";
import type { ProcConditionType } from "./proc-rules.interface";
import type { EngineCondition } from "./proc-rows-engine";
import type { StanceProcsService } from "./stance-procs.service";

/** What a condition says of a spell now: holds, does not, or the game does not tell (undefined). */
type Check = (this: void, spellId: number, condition: EngineCondition) => boolean | undefined;

/** The parts of the game the checks ask. */
export interface CheckedGame {
    spells: SpellsService;
    player: PlayerService;
    units: UnitsService;
    spellDetails: SpellDetailsService;
    stanceProcs: StanceProcsService;
    cooldownViewer: CooldownViewerService;
    auras: AurasService;
    buffState: BuffStateService;
    tracker: CooldownTrackerService;
}

export class ProcConditionChecks {
    private readonly checks: { [conditionType in ProcConditionType]?: Check };

    constructor(private readonly game: CheckedGame) {
        const { player, spellDetails, stanceProcs, tracker } = game;
        this.checks = {
            usable: (spellId) => this.isUsable(spellId),
            buff: (_spellId, condition) => this.isBuffUp(condition.value ?? 0, condition.isOwn === true),
            targetType: (spellId, condition) => this.isTargetOfType(spellId, condition),
            afterBlock: () => stanceProcs.isAfterAvoided("BLOCK"),
            afterDodge: () => stanceProcs.isAfterAvoided("DODGE"),
            afterParry: () => stanceProcs.isAfterAvoided("PARRY"),
            targetDodged: () => stanceProcs.hasTargetDodged(),
            free: (spellId) => spellDetails.isFreeNow(spellId),
            instant: (spellId) => spellDetails.isInstantNow(spellId),
            // Only a yes counts: the game gives no answer without a target, or for a spell it cannot range
            inRange: (spellId) => spellDetails.isInRange(spellId, "target") === true,
            myRole: (_spellId, condition) => this.isMyRole(condition.value ?? 0),
            myTree: (_spellId, condition) => condition.value !== undefined && player.findMainTalentTree() === condition.value,
            myStance: (_spellId, condition) => this.isMyStance(condition.value ?? 0),
            spellReady: (_spellId, condition) => condition.value !== undefined && tracker.getRemaining(condition.value) <= READY_MARGIN,
            comboPoints: (_spellId, condition) => {
                const points = player.readComboPoints();
                return points !== undefined ? points >= (condition.value ?? 1) : undefined;
            },
        };
    }

    /** The condition's answer for the spell, NOT left to the evaluator; a type with no check here tells nothing. */
    judgeCondition(spellId: number, condition: EngineCondition): boolean | undefined {
        return this.checks[condition.type]?.(spellId, condition);
    }

    isUsable(spellId: number): boolean {
        return this.game.spellDetails.readUsability(spellId).isUsable === true;
    }

    /**
     * Is the buff on the player: by its aura, else its icon in the Cooldown Manager; for a rule of the player's, also by the
     * addon's memory of it (cast, or seen before the fight hid it), as a missing buff is told. Out of a fight no aura is no buff.
     */
    private isBuffUp(buffId: number, isOwn: boolean): boolean | undefined {
        const { auras, buffState, cooldownViewer, player, spells } = this.game;
        // Asked every time, for the memory to keep up (it reads the aura, and remembers it for the fight); it counts last
        const isRemembered = isOwn && buffState.hasAura(buffId);
        if (auras.readPlayerAura(buffId)?.isFound === true) return true;
        // The icon in the Cooldown Manager, where it has a say, over the memory: a buff can end before its time
        const name = spells.getSpellName(buffId);
        const isIconUp = name !== undefined ? cooldownViewer.isBuffActive(name) : undefined;
        if (isIconUp !== undefined) return isIconUp;
        if (isRemembered) return true;
        return player.isInCombat() ? undefined : false;
    }

    /** Is the player's assigned role in the group this one? With no role assigned (solo, or none set) it is no role. */
    private isMyRole(role: number): boolean {
        const token = GROUP_ROLE_TOKENS[role];
        return token !== undefined && this.game.player.getGroupRole() === token;
    }

    /**
     * Is the player in this stance or form (by its spell)? None active (a druid in caster form) is none; a stance bar the
     * game hides tells nothing.
     */
    private isMyStance(stanceId: number): boolean | undefined {
        const forms = this.game.player.listShapeshiftForms();
        if (forms.some((form) => form.isActive === undefined)) return undefined;
        return forms.some((form) => form.isActive === true && form.spellId === stanceId);
    }

    /**
     * A living enemy of the rule's creature type is targeted, and the spell can be cast. Where the game hides the type, the
     * spell's range check stands in for a rule that says so (a spell that hits nothing else); else nobody can tell.
     */
    private isTargetOfType(spellId: number, condition: EngineCondition): boolean | undefined {
        const { player, units, spellDetails } = this.game;
        if (!player.hasEnemyTarget()) return false;
        const typeId = units.getCreatureTypeId("target");
        if (typeId !== undefined) return typeId === condition.value && this.isUsable(spellId);
        if (condition.isRangeFallback !== true) return undefined;
        return spellDetails.isInRange(spellId, "target") === true && this.isUsable(spellId);
    }
}

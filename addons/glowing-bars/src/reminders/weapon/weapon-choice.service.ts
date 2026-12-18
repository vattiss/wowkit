// Which weapon buff the player should keep up: the player's pick if learned; else, of the learned ones, the one last put
// on that hand (kept per character), the main talent tree's, or the best. A buff put on with an item (a rogue poison, a warlock stone) glows on the item while the player has
// some of it, else on the spell that makes it (a warlock's), else on the item.
import { OnEvent } from "@wowkit/core";
import type { AddonSettingsService } from "../../settings/settings.interface";
import type { StyleService } from "../../settings/style.service";
import { isTalentTreeOn } from "../../tick/when-state";
import { buildSwitchKey } from "../../settings/switch-keys";
import {
    type ActionBarsService,
    type BagsService,
    type PlayerService,
    type SpellsService,
    buildNameKey,
    isSameName,
    doesTextName,
} from "@wowkit/wow";
import type { PickedWeaponBuff } from "../reminders.interface";
import type { WeaponBuff } from "./weapon-buff.interface";
import {
    OFFHAND_PRIORITY,
    TALENT_WEAPON_BUFFS,
    WEAPON_BUFF_BY_ENCHANT,
    WEAPON_BUFF_BY_SPELL,
    WEAPON_BUFFS,
    WEAPON_PRIORITY,
} from "./weapon-buffs.constants";

/** The key of the weapon buff last put on a hand, in the saved settings. */
function getLastWeaponKey(isOffhand: boolean): string {
    return isOffhand ? "weapon:off" : "weapon:main";
}

/** A class with no weapon buff: one empty list (nobody changes it). */
const NO_WEAPON_BUFFS: WeaponBuff[] = [];

export class WeaponChoiceService {
    private weaponNames: LuaSet<string> | undefined;
    private readonly tokenCache = new LuaMap<WeaponBuff, string[]>();
    private styles: StyleService | undefined;

    constructor(
        private readonly player: PlayerService,
        private readonly spells: SpellsService,
        private readonly settings: AddonSettingsService,
        private readonly actionBars: ActionBarsService,
        private readonly bags: BagsService,
    ) {}

    /** The looks of the rows: a weapon buff whose row's Talent does not hold is not picked (see createPickedWeaponBuff). */
    useLooks(styles: StyleService): void {
        this.styles = styles;
    }

    @OnEvent("spells.invalidated")
    forgetNames(): void {
        this.weaponNames = undefined;
        for (const [entry] of this.tokenCache) this.tokenCache.delete(entry);
    }

    getWeaponChoices(): WeaponBuff[] {
        const token = this.player.getClassToken();
        return (token !== undefined ? WEAPON_BUFFS[token] : undefined) ?? NO_WEAPON_BUFFS;
    }

    isWeaponBuffLearned(entry: WeaponBuff): boolean {
        return this.findUsableId(entry) !== undefined;
    }

    /** Is the class's weapon buff of this name (any rank) on in the table? One the class does not have is not switched off. */
    isSwitchedOn(name: string | undefined): boolean {
        const listed = this.getWeaponChoices().find((choice) => isSameName(this.spells.getSpellName(choice.id), name));
        return listed === undefined || this.settings.get("enabledSpells")[buildSwitchKey("weaponBuff", listed.id)] !== false;
    }

    /** The class coats both weapons (rogue). */
    hasOffhandChoice(): boolean {
        const token = this.player.getClassToken();
        return token !== undefined && OFFHAND_PRIORITY[token] !== undefined;
    }

    /** The class coats both weapons and an off-hand weapon is equipped. */
    isCoatingBothWeapons(): boolean {
        return this.hasOffhandChoice() && this.player.isOffhandWeaponEquipped();
    }

    /** A weapon buff was put on a hand (by its spell, or by the enchant the hand now shows): it is the one to glow next. */
    noteWeaponBuffPut(entry: WeaponBuff | undefined, isOffhand: boolean): void {
        if (entry === undefined || !this.getWeaponChoices().includes(entry)) return;
        const lastBuffs = this.settings.get("lastBuffs");
        const key = getLastWeaponKey(isOffhand);
        if (lastBuffs[key] !== entry.id) this.settings.change("lastBuffs", { ...lastBuffs, [key]: entry.id });
    }

    /** The enchant a hand shows now: the weapon buff of it, if it is one of the class. */
    noteWeaponEnchant(enchantId: number | undefined, isOffhand: boolean): void {
        if (enchantId !== undefined) this.noteWeaponBuffPut(WEAPON_BUFF_BY_ENCHANT.get(enchantId), isOffhand);
    }

    /**
     * The automatic pick: the one last put on the hand, else the main talent tree's, else the best already learned. Of the
     * buffs put on with an item, one in the bags only (on no button, so nothing of it glows) only when none is on a button,
     * unless it is the one last put on.
     */
    findAutomaticWeaponBuff(isOffhand: boolean): PickedWeaponBuff | undefined {
        return this.pickAutomatically(isOffhand, false) ?? this.pickAutomatically(isOffhand, true);
    }

    private pickAutomatically(isOffhand: boolean, isBagsCounted: boolean): PickedWeaponBuff | undefined {
        const choices = this.getWeaponChoices();
        const preferred = this.findPreferredWeaponBuff(choices, isOffhand, isBagsCounted);
        if (preferred) return preferred;
        const token = this.player.getClassToken();
        const order = token !== undefined ? (isOffhand ? OFFHAND_PRIORITY : WEAPON_PRIORITY)[token] : undefined;
        for (const key of order ?? []) {
            const found = this.createPickedWeaponBuff(
                choices.find((choice) => choice.key === key),
                isBagsCounted,
            );
            if (found) return found;
        }
        for (const entry of choices) {
            const found = this.createPickedWeaponBuff(entry, isBagsCounted);
            if (found) return found;
        }
        return undefined;
    }

    /** The weapon buff last put on the hand, else the main talent tree's; undefined when neither can be picked. */
    private findPreferredWeaponBuff(choices: WeaponBuff[], isOffhand: boolean, isBagsCounted: boolean): PickedWeaponBuff | undefined {
        const last = this.settings.get("lastBuffs")[getLastWeaponKey(isOffhand)];
        // The one the player put on last, in the bags only too: they use it (another on a button would ask to replace it)
        const lastPick = this.createPickedWeaponBuff(choices.find((choice) => choice.id === last));
        if (lastPick) return lastPick;
        const token = this.player.getClassToken();
        const tree = this.player.findMainTalentTree();
        const talentKey = token !== undefined && tree !== undefined ? TALENT_WEAPON_BUFFS[token]?.[tree] : undefined;
        return this.createPickedWeaponBuff(
            choices.find((choice) => choice.key === talentKey),
            isBagsCounted,
        );
    }

    /** The player's pick if it is learned, otherwise the automatic one. */
    findSelectedWeaponBuff(isOffhand = false): PickedWeaponBuff | undefined {
        // A class with no weapon buff: nothing to pick
        if (this.getWeaponChoices().length === 0) return undefined;
        const key = isOffhand ? this.settings.get("weaponBuffOff") : this.settings.get("weaponBuff");
        const chosen =
            key !== undefined && key !== "auto"
                ? this.createPickedWeaponBuff(this.getWeaponChoices().find((choice) => choice.key === key))
                : undefined;
        return chosen ?? this.findAutomaticWeaponBuff(isOffhand);
    }

    /** The weapon buff a cast put on, by spell ID, by a rank the table misses, or by the cast name. */
    findWeaponBuffForCast(spellId: number | undefined, castName: string | undefined): WeaponBuff | undefined {
        if (spellId !== undefined) {
            const entry = WEAPON_BUFF_BY_SPELL.get(spellId);
            if (entry) return entry;
            const name = this.spells.getSpellName(spellId);
            const selected =
                name !== undefined && this.getWeaponNameSet().has(buildNameKey(name)) ? this.findSelectedWeaponBuff()?.entry : undefined;
            if (selected) return selected;
        }
        if (castName !== undefined) return this.getWeaponChoices().find((choice) => this.doesMatchName(choice, castName));
        return undefined;
    }

    /** The keys of the texts that show the buff in a weapon tooltip (see doesTextName). */
    getWeaponMatchTokens(entry: WeaponBuff): string[] {
        const cached = this.tokenCache.get(entry);
        if (cached) return cached;
        const tokens: string[] = [];
        const add = (token: string | undefined) => {
            if (token === undefined || token === "") return;
            const key = buildNameKey(token);
            if (key !== "" && !tokens.includes(key)) tokens.push(key);
        };
        for (const token of entry.match) add(token);
        for (const id of [entry.id, ...(entry.ranks ?? [])]) {
            add(this.spells.getSpellName(id));
            add(this.spells.getHintName(id));
        }
        this.tokenCache.set(entry, tokens);
        return tokens;
    }

    /**
     * What glows of a buff put on with an item: the highest rank on the bars that the player has some of (as the spell
     * the item casts); with none in the bags, the spell that makes the item (a warlock's stone) if it can be cast now, else the highest rank on
     * the bars; with neither on the bars, the highest rank in the bags where `isBagsCounted`.
     */
    private findItemRank(entry: WeaponBuff, items: { item: number; spell: number }[], isBagsCounted: boolean): number | undefined {
        const onBars = items.filter(({ spell }) => this.actionBars.isOnBars(spell));
        const owned = onBars.filter(({ item }) => this.bags.getItemCount(item) > 0);
        if (owned.length > 0) return owned[owned.length - 1]!.spell;
        const maker = this.findLearnedId(entry);
        // A stone that cannot be made now (no Soul Shard) is no reminder: nothing of it glows
        if (maker !== undefined && this.spells.isCastable(maker) === false) return undefined;
        if (maker !== undefined && (onBars.length === 0 || this.actionBars.isOnBars(maker))) return maker;
        if (onBars.length > 0 || !isBagsCounted) return onBars[onBars.length - 1]?.spell;
        // None on the bars: the highest in the bags still counts (a rogue's poison bought, not put on a button yet)
        const inBags = items.filter(({ item }) => this.bags.getItemCount(item) > 0);
        return inBags[inBags.length - 1]?.spell;
    }

    /** The rank to cast of this weapon buff: of an item, the one on the bars; else the highest learned. */
    private findUsableId(entry: WeaponBuff | undefined, isBagsCounted = true): number | undefined {
        return entry?.items !== undefined ? this.findItemRank(entry, entry.items, isBagsCounted) : this.findLearnedId(entry);
    }

    /** The highest learned rank of this weapon buff. */
    private findLearnedId(entry: WeaponBuff | undefined): number | undefined {
        if (!entry) return undefined;
        const ranks = entry.ranks ?? [];
        for (let i = ranks.length - 1; i >= 0; i--) {
            if (this.spells.isLearned(ranks[i])) return ranks[i];
        }
        // The ID must still name this buff (a client can give an old ID to another spell); otherwise
        // the name decides (rogue poisons carry their name)
        if (
            this.spells.isLearned(entry.id) &&
            (entry.name === undefined || isSameName(this.spells.getSpellName(this.spells.resolve(entry.id) ?? entry.id), entry.name))
        ) {
            return entry.id;
        }
        if (entry.name !== undefined) {
            const byName = this.spells.resolveFromName(entry.name);
            if (byName !== undefined && this.spells.isLearned(byName)) return byName;
        }
        return undefined;
    }

    /**
     * A weapon buff switched off in the table, or whose row's Talent does not hold (Firestone for Destruction alone), is never
     * picked: the next one takes its place. `isBagsCounted`: a buff put on with an item counts when it is in the bags only, on no
     * button.
     */
    private createPickedWeaponBuff(entry: WeaponBuff | undefined, isBagsCounted = true): PickedWeaponBuff | undefined {
        if (entry !== undefined && this.settings.get("enabledSpells")[buildSwitchKey("weaponBuff", entry.id)] === false) return undefined;
        const spellId = this.findUsableId(entry, isBagsCounted);
        if (entry === undefined || spellId === undefined) return undefined;
        const talentTree = this.styles?.getStyle("weaponBuff", spellId).talentTree;
        return isTalentTreeOn(this.player, talentTree) ? { entry, spellId } : undefined;
    }

    private getWeaponNameSet(): LuaSet<string> {
        if (this.weaponNames && !this.weaponNames.isEmpty()) return this.weaponNames;
        this.weaponNames = new LuaSet();
        for (const [, list] of pairs(WEAPON_BUFFS)) {
            for (const entry of list ?? []) {
                const name = this.spells.getSpellName(entry.id);
                if (name !== undefined) this.weaponNames.add(buildNameKey(name));
                if (entry.name !== undefined) this.weaponNames.add(buildNameKey(entry.name));
            }
        }
        return this.weaponNames;
    }

    private doesMatchName(entry: WeaponBuff, name: string): boolean {
        if (entry.match.some((token) => doesTextName(name, token))) return true;
        return [entry.id, ...(entry.ranks ?? [])].some((id) => isSameName(this.spells.getSpellName(id), name));
    }
}

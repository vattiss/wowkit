// Which spell sits on which action button: every button is read (its slot, what it casts, its icon) and mapped by
// spell ID, name and icon.
//
// Forever rules: never call C_TooltipInfo.GetAction while mapping the bars (tooltips froze the
// client when many slots updated after a quest turn-in), and map the bars a few buttons per frame.
// The client's own bars are mapped (Blizzard's, and the gamepad bars Forever draws in its gamepad mode), and Bartender4's,
// Dominos's and EllesmereUI's: their buttons keep their action slot where Blizzard's do.
import { type EventBus, OnEvent, OnGameEvent, type OnFirstLogin } from "@wowkit/core";
import type { ButtonRegistryService, ButtonShape } from "./button-registry.service";
import type { ClockService } from "./clock.service";
import { findButtonItem, findItemUseSpell, getItemButtonKey, readTextureKey } from "./utils/item-button.utils";
import { clearMap, pushToList, removeFromLists } from "./utils/lua-map.utils";
import { listIconButtons } from "./utils/spell-icon.utils";
import { buildButtonKey, findMacroOfAction, findSpellMacroOfSlot, isMacroSlot, readMacroSpells } from "./utils/macro-text.utils";
import { attempt, attemptMulti } from "./utils/protected-call.utils";
import { getReadableId, isReadable } from "./utils/secret-value.utils";
import type { SpellsService } from "./spells.service";
import { findBarNumber } from "./bar-names";
import { listButtonsToMap, readActionSlot } from "./bar-queue";

declare module "@wowkit/core/event-bus" {
    interface AppEvents {
        /** The action bars were mapped again. */
        "bars.mapped": [];
    }
}

/** Buttons mapped per frame. */
const MAP_BUDGET = 20;
/** Mapping is skipped when the last one is more recent than this (unless forced). */
const MAP_THROTTLE = 2;

export class ActionBarsService implements OnFirstLogin {
    private readonly buttonsBySpell = new LuaMap<number, ActionButton[]>();
    private readonly buttonsByName = new LuaMap<string, ActionButton[]>();
    private readonly buttonsByNameKey = new LuaMap<string, ActionButton[]>();
    private readonly buttonsByIcon = new LuaMap<number | string, ActionButton[]>();
    /** The names of the spells a macro on the bars casts. */
    private readonly macroSpellNames = new LuaMap<string, boolean>();
    /** The action slot each mapped button shows. */
    private readonly slotByButton = new LuaMap<ActionButton, number>();
    /** The `action` field of each mapped button that has one, as it was then: read again without a call, to see it paged. */
    private readonly actionByButton = new LuaMap<ActionButton, number>();
    /** The buttons found paged at the last look: the same list each time. */
    private readonly paged: ActionButton[] = [];
    /** Is a map of the bars going on, a few buttons per frame? */
    private isMapping = false;
    private lastMapAt = 0;
    private mapGeneration = 0;
    /** When the player last changed the bars (a form, a stance, a page, a slot); the map is old until it is mapped again. */
    private barsChangedAt = -10;
    /** Does a macro on the bars use something the game could not name: an item the player may not have yet? */
    private hasUnknownMacroUse = false;
    /** The weapon each macro button puts something on, where its text says (/use 16 or /use 17). */
    private readonly handSlotOfButton = new LuaMap<ActionButton, number>();
    /** The macro buttons whose text was read: what they cast is known, so their icon tells nothing more. */
    private readonly readMacroButtons = new LuaMap<ActionButton, boolean>();
    /** The buttons found for a spell, kept until a button or a spell changes: a tick asks for them often. Read only. */
    private foundButtons = new LuaMap<number, ActionButton[]>();
    /** Do macros with #showtooltip or #show count for every spell they cast, not only the one they show? */
    private isEveryMacroSpell = false;

    constructor(
        private readonly clock: ClockService,
        private readonly spells: SpellsService,
        private readonly bus: EventBus,
        private readonly registry: ButtonRegistryService,
    ) {}

    /** The bars are mapped once, at the first login. */
    onFirstLogin(): void {
        this.mapBars(true);
    }

    noteBarsChanged(): void {
        this.barsChangedAt = this.clock.getCurrentTime();
    }

    /**
     * The mapped buttons that show another slot than when they were mapped. A bar addon can page its bars with no event of
     * the game's: Dominos by a modifier key or by the target. Their `action` field is enough where they have one.
     */
    listPagedButtons(): ActionButton[] {
        for (let index = this.paged.length; index > 0; index--) this.paged.pop();
        for (const [button, slot] of this.slotByButton) {
            const action = button.action;
            const actionAtMap = this.actionByButton.get(button);
            const isPaged =
                actionAtMap !== undefined && type(action) === "number" ? action !== actionAtMap : this.getActionSlot(button) !== slot;
            if (isPaged) this.paged.push(button);
        }
        return this.paged;
    }

    /**
     * Maps these buttons again, the others staying as they are: a page changed only them. A macro on one of them (its names
     * may be another button's too), or a map going on, maps every button again.
     */
    mapButtonsAgain(buttons: ActionButton[]): void {
        const hasMacro = buttons.some((button) => isMacroSlot(this.slotByButton.get(button)) || isMacroSlot(this.getActionSlot(button)));
        if (this.isMapping || hasMacro) {
            this.mapBars(true);
            return;
        }
        for (const button of buttons) {
            for (const map of [this.buttonsBySpell, this.buttonsByName, this.buttonsByNameKey, this.buttonsByIcon])
                removeFromLists(map as unknown as LuaMap<AnyNotNil, ActionButton[]>, button);
            for (const map of [this.slotByButton, this.actionByButton, this.handSlotOfButton, this.readMacroButtons]) map.delete(button);
            this.addButton(button);
        }
        this.bus.emit("bars.mapped");
    }

    getSecondsSinceBarsChanged(): number {
        return this.clock.getCurrentTime() - this.barsChangedAt;
    }

    /** An item came into the bags: a macro that uses it is read again, now that the game can tell what it is. */
    @OnGameEvent("BAG_UPDATE_DELAYED")
    mapBarsForMacroItems(): void {
        if (this.hasUnknownMacroUse) this.mapBars(false);
    }

    /** Maps every action button, a few per frame. `isForced` ignores the throttle. */
    mapBars(isForced: boolean): void {
        if (!isForced && this.lastMapAt > 0 && this.clock.getCurrentTime() - this.lastMapAt < MAP_THROTTLE) return;
        const maps = [
            this.buttonsBySpell,
            this.buttonsByName,
            this.buttonsByNameKey,
            this.buttonsByIcon,
            this.slotByButton,
            this.actionByButton,
        ];
        for (const map of [...maps, this.macroSpellNames, this.handSlotOfButton, this.readMacroButtons])
            clearMap(map as unknown as LuaMap<AnyNotNil, unknown>);
        this.forgetFoundButtons();
        this.hasUnknownMacroUse = false;
        this.lastMapAt = this.clock.getCurrentTime();
        this.isMapping = true;

        const queue = listButtonsToMap(this.registry);

        this.mapGeneration += 1;
        const generation = this.mapGeneration;
        let next = 0;
        const mapNextButtons = () => {
            if (generation !== this.mapGeneration) return;
            for (let budget = MAP_BUDGET; next < queue.length && budget > 0; budget--) {
                const entry = queue[next++]!;
                if ("spellButton" in entry) {
                    this.addSpell((entry.spellButton as { spellID?: unknown }).spellID, entry.spellButton);
                } else if (!("stance" in entry)) {
                    this.addButton(entry.button);
                } else if (entry.button) {
                    const [didSucceed, , , , spellId] = attemptMulti(() => GetShapeshiftFormInfo(entry.stance));
                    if (didSucceed) this.addSpell(spellId, entry.button);
                }
            }
            if (next < queue.length) C_Timer.After(0, mapNextButtons);
            else {
                this.isMapping = false;
                this.bus.emit("bars.mapped");
            }
        };
        mapNextButtons();
    }

    /**
     * The action bar a button is on, numbered as the game's Edit Mode numbers them: 1 is the main bar, 2 to 8 the others.
     * Undefined for the buttons of no numbered bar (the totem bar, the stance bar).
     */
    getBarNumber(button: ActionButton): number | undefined {
        if (this.registry.isRegistered(button)) return this.registry.findBar(button);
        return findBarNumber(button.GetName() ?? "");
    }

    /** Did another addon register the button? */
    isRegistered(button: ActionButton): boolean {
        return this.registry.isRegistered(button);
    }

    /**
     * The shape of a button: the one it was registered with (another addon's), else the one EllesmereUI applied to it,
     * else the one it says itself (the gamepad bars of Forever keep it in `activeButtonShape`), else round by its name
     * where an addon says so; undefined for the others, which are square. `isIcon`: an icon of the Cooldown Manager, which
     * keeps its own shape where an addon makes every button round.
     */
    getButtonShape(button: ActionButton, isIcon = false): ButtonShape | undefined {
        return this.registry.findShape(button, (button as { activeButtonShape?: ButtonShape }).activeButtonShape, isIcon);
    }

    /** The buttons a spell sits on: by ID, resolved ID and name; by its (rarely shared) icon only when none is found so. */
    findButtonsOf(spellId: number | undefined): ActionButton[] {
        const key = getReadableId(spellId);
        const kept = key !== undefined ? this.foundButtons.get(key) : undefined;
        if (kept !== undefined) return kept;
        const found = this.findButtonsNow(spellId);
        // Not while the bars are being mapped: the buttons found are only those mapped so far
        if (key !== undefined && !this.isMapping) this.foundButtons.set(key, found);
        return found;
    }

    /** A button was mapped, or a spell's ID or name may have changed: the buttons of a spell are found again. */
    @OnEvent("spells.invalidated", "spells.refreshed", "spellbook.indexed", "bars.mapped")
    forgetFoundButtons(): void {
        this.foundButtons = new LuaMap();
    }

    private findButtonsNow(spellId: number | undefined): ActionButton[] {
        const out: ActionButton[] = [];
        const seen = new LuaSet<ActionButton>();
        const take = (list: ActionButton[] | undefined) => {
            for (const button of list ?? []) {
                if (!seen.has(button)) {
                    seen.add(button);
                    out.push(button);
                }
            }
        };
        const id = getReadableId(spellId);
        const resolved = getReadableId(this.spells.resolve(spellId));
        if (id !== undefined) take(this.buttonsBySpell.get(id));
        if (resolved !== undefined && resolved !== id) take(this.buttonsBySpell.get(resolved));
        const name = this.getReadableSpellName(id) ?? this.getReadableSpellName(resolved);
        if (name !== undefined) {
            take(this.buttonsByName.get(name));
            const key = buildButtonKey(name);
            if (key !== undefined) take(this.buttonsByNameKey.get(key));
        }
        // The icon is the last resort: a button found by the spell or its name is the one (the ranks of a poison share
        // one icon, and only the one rank asked for glows)
        const { buttonsByIcon, readMacroButtons } = this;
        if (out.length === 0) for (const list of listIconButtons(this.spells, buttonsByIcon, readMacroButtons, id, resolved)) take(list);
        return out;
    }

    /** The action slot of a button the spell sits on (for the client's range check); undefined when none. */
    findSlotOf(spellId: number | undefined): number | undefined {
        for (const button of this.findButtonsOf(spellId)) {
            const slot = this.slotByButton.get(button);
            if (slot !== undefined) return slot;
        }
        return undefined;
    }

    /** The buttons on the screen now that hold exactly this spell ID, not another rank of its name. */
    listShownButtonsWith(spellId: number): ActionButton[] {
        return (this.buttonsBySpell.get(spellId) ?? []).filter((button) => attempt(() => button.IsVisible()) === true);
    }

    /** Every spell of a macro counts, or only the one it shows (see readMacroSpells); the bars are mapped again on a change. */
    useEveryMacroSpell(isOn: boolean): void {
        if (isOn === this.isEveryMacroSpell) return;
        this.isEveryMacroSpell = isOn;
        this.mapBars(true);
    }

    /** Does the button hold a macro? */
    isMacroButton(button: ActionButton): boolean {
        return isMacroSlot(this.getActionSlot(button));
    }

    /** The weapon a macro button puts something on; undefined where it does not say. */
    findMacroHandSlot(button: ActionButton): number | undefined {
        return this.handSlotOfButton.get(button);
    }

    /** Have the bars been mapped at least once? */
    isMapped(): boolean {
        return this.lastMapAt > 0;
    }

    /** Is the spell on a button, or somewhere else it can light up (see ButtonRegistryService.useOtherPlaces)? */
    isOnBars(spellId: number | undefined): boolean {
        return this.findButtonsOf(spellId).length > 0 || this.registry.isInOtherPlace(spellId);
    }

    /** The IDs of the spells that sit on at least one button. */
    listSpellIdsOnBars(): number[] {
        const ids: number[] = [];
        for (const [id] of this.buttonsBySpell) ids.push(id);
        return ids;
    }

    /** Does a macro on the bars cast this spell? Which rank it casts cannot be told from the ID found for its name. */
    isInMacro(name: string): boolean {
        return this.macroSpellNames.has(buildButtonKey(name) ?? name);
    }

    private getReadableSpellName(spellId: number | undefined): string | undefined {
        const id = getReadableId(spellId);
        if (id === undefined) return undefined;
        const name = this.spells.getSpellInfo(id)?.name;
        return name !== undefined && isReadable(name) && name !== "" ? name : undefined;
    }

    private addSpellName(name: string, button: ActionButton): void {
        pushToList(this.buttonsByName, name, button);
        const key = buildButtonKey(name);
        if (key !== undefined) pushToList(this.buttonsByNameKey, key, button);
    }

    private addSpell(spellId: unknown, button: ActionButton): void {
        const id = getReadableId(spellId);
        if (id === undefined) return;
        pushToList(this.buttonsBySpell, id, button);
        const name = this.getReadableSpellName(id);
        if (name !== undefined) this.addSpellName(name, button);
    }

    private addIcons(button: ActionButton, slot: number): void {
        const add = (value: unknown) => {
            const key = readTextureKey(value);
            if (key !== undefined) pushToList(this.buttonsByIcon, key, button);
        };
        add(attempt(C_ActionBar.GetActionTexture, slot));
        const name = button.GetName();
        const icon = button.icon ?? button.Icon ?? (name !== undefined ? this.getGlobal<Texture>(`${name}Icon`) : undefined);
        if (icon) add(attempt(() => icon.GetTexture()));
    }

    /** Reads the macro of the button, if it has one; the spell the macro shows now, when the game gives it by the macro. */
    private addButtonMacro(button: ActionButton, slot: number | undefined, kind: string | undefined, id: unknown): number | undefined {
        const shownMacro = kind === "spell" && slot !== undefined ? findSpellMacroOfSlot(slot) : undefined;
        if (shownMacro !== undefined) this.addMacroSpells(shownMacro, button);
        if (kind !== "macro" || id === undefined) return undefined;
        this.addMacroSpells(id as number | string, button);
        return getReadableId(attempt(GetMacroSpell, id as number | string));
    }

    /** The spells and the items a macro on the bars names. */
    private addMacroSpells(macro: number | string, button: ActionButton): void {
        const found = readMacroSpells(macro, this.isEveryMacroSpell);
        for (const name of found.names) {
            this.macroSpellNames.set(buildButtonKey(name) ?? name, true);
            this.addSpellName(name, button);
        }
        for (const spellId of found.spellIds) this.addSpell(spellId, button);
        if (found.hasUnknownUse) this.hasUnknownMacroUse = true;
        if (found.handSlot !== undefined) this.handSlotOfButton.set(button, found.handSlot);
        if (found.isRead) this.readMacroButtons.set(button, true);
    }

    private addButton(button: ActionButton): void {
        const slot = this.getActionSlot(button);
        let [kind, id] = this.getButtonAction(button, slot);
        const macroSpell = this.addButtonMacro(button, slot, kind, id);
        if (macroSpell !== undefined) [kind, id] = ["spell", macroSpell];
        if (slot !== undefined) this.slotByButton.set(button, slot);
        if (type(button.action) === "number") this.actionByButton.set(button, button.action!);
        const itemId = findButtonItem(this, button);
        if (itemId !== undefined) pushToList(this.buttonsBySpell, getItemButtonKey(itemId), button);
        if (slot !== undefined && attempt(C_ActionBar.HasAction, slot) === true) this.addIcons(button, slot);
        if (kind === "spell" && id !== undefined) {
            this.addSpell(getReadableId(this.spells.getSpellInfo(getReadableId(id))?.spellID) ?? getReadableId(id), button);
        }
    }

    private readonly getGlobal = <T>(name: string): T | undefined => (_G as unknown as { [name: string]: T | undefined })[name];

    /** A value equal to `expected`; secret values never are (comparing them would raise an error). */
    private isToken(value: unknown, expected: string): boolean {
        return isReadable(value) && value === expected;
    }

    /** The slot the button shows now (see readActionSlot). */
    getActionSlot(button: ActionButton): number | undefined {
        return readActionSlot(button);
    }

    /** What an action slot holds: "spell" with a spell ID, "macro" with a macro, or nothing known. */
    private getSlotAction(slot: number): LuaMultiReturn<[kind: string | undefined, id: unknown]> {
        const [didSucceed, kind, actionId, subType, spellFromAction] = attemptMulti(() => GetActionInfo(slot));
        if (!didSucceed) return $multi(undefined, undefined);
        if (this.isToken(kind, "spell")) return $multi("spell", getReadableId(spellFromAction) ?? getReadableId(actionId));
        if (this.isToken(kind, "macro")) return this.readMacroAction(actionId, subType, slot);
        const itemSpell = this.isToken(kind, "item") ? findItemUseSpell(getReadableId(actionId)!) : undefined;
        if (itemSpell !== undefined) return $multi("spell", itemSpell);
        return $multi(undefined, undefined);
    }

    /** A macro that shows a spell: the game then gives the ID of that spell, not of the macro, whose text cannot be read by it. */
    private readMacroAction(actionId: unknown, subType: unknown, slot: number): LuaMultiReturn<[kind: string | undefined, id: unknown]> {
        if (!this.isToken(subType, "spell")) return $multi("macro", findMacroOfAction(slot, subType, actionId));
        const spellId = getReadableId(actionId);
        const name = this.getReadableSpellName(spellId);
        if (name !== undefined) this.macroSpellNames.set(buildButtonKey(name) ?? name, true);
        return $multi("spell", spellId);
    }

    /** What the button casts: "spell" with a spell ID, "macro" with a macro, or nothing known. */
    private getButtonAction(button: ActionButton, slot: number | undefined): LuaMultiReturn<[kind: string | undefined, id: unknown]> {
        const attrType = attempt(() => button.GetAttribute("type"));
        if (attrType === "spell" || attrType === "macro")
            return $multi(
                attrType,
                attempt(() => button.GetAttribute(attrType)),
            );
        if (attrType !== undefined && attrType !== "action") return $multi(attrType, undefined);
        if (slot === undefined || !attempt(C_ActionBar.HasAction, slot) === true) return $multi(attrType, undefined);
        const [kind, id] = this.getSlotAction(slot);
        return $multi(kind ?? attrType, id);
    }
}

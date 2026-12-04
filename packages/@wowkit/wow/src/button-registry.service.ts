// The buttons other addons registered (a UI addon with bars of its own, through an addon's API): action buttons, with the
// bar each counts as, and stance buttons, with the stance each stands for. The bars are mapped with them
// (ActionBarsService), and the faded bars fade them (BarFadeService). A button may say its shape, and its glow takes it
// (GlowService); so does the shape EllesmereUI applied to its buttons (see ellesmere-shapes); the buttons whose names start
// so count as round where they say none (an addon's choice).
import { findEllesmereButtons, readEllesmereShape, type EllesmereButtons } from "./ellesmere-shapes";
import { attempt } from "./utils/protected-call.utils";

/** The shape of a button, named as the gamepad bars of Forever name theirs (their `activeButtonShape`). */
export type ButtonShape = "Circle" | "Square";

export class ButtonRegistryService {
    /** The starts of the names of buttons that count as round where nothing else says their shape (an addon's choice). */
    private roundPrefixes: string[] = [];
    /** Does every button count as round (an addon's choice)? */
    private isAllRound = false;
    /** The action buttons, with the bar each counts as: 1 to 8, or 0 for none. */
    private readonly bars = new LuaMap<ActionButton, number>();
    /** The stance buttons, with the stance each stands for. */
    private readonly stances = new LuaMap<ActionButton, number>();
    private isThereElse: ((this: void, spellId: number) => boolean) | undefined;
    /** The shape each button said it has, when it said one. */
    private readonly shapes = new LuaMap<ActionButton, ButtonShape>();
    /** EllesmereUI's table of its buttons, once found. */
    private ellesmereButtons: EllesmereButtons | undefined;

    /**
     * An action button, counting as the bar `bar` (1 to 8), or as no bar, and of the shape `shape` when it says one. It
     * keeps its action slot where Blizzard's do.
     */
    registerButton(button: ActionButton, bar: number | undefined, shape?: ButtonShape): void {
        this.bars.set(button, bar ?? 0);
        this.setShape(button, shape);
    }

    /** A stance button, standing for the stance `stance` (1 the first form, a paladin's first aura), of the shape `shape`. */
    registerStanceButton(button: ActionButton, stance: number, shape?: ButtonShape): void {
        this.stances.set(button, stance);
        this.setShape(button, shape);
    }

    /** The buttons whose names start with one of these count as round, where they say no shape of their own; none for []. */
    useRoundPrefixes(prefixes: string[]): void {
        this.roundPrefixes = prefixes;
    }

    /** Every button counts as round, whatever shape it says (an addon's choice, for a UI whose round buttons say none). */
    useRoundForAll(isAll: boolean): void {
        this.isAllRound = isAll;
    }

    /**
     * Round for every button where all count as round (not for an icon of the Cooldown Manager, `isIcon`); else the shape a
     * registered button said it has, else the one EllesmereUI applied to it, else the one the button says itself
     * (`ownShape`), else round by its name; undefined when none says.
     */
    findShape(button: ActionButton, ownShape?: ButtonShape, isIcon = false): ButtonShape | undefined {
        if (this.isAllRound && !isIcon) return "Circle";
        return (
            this.shapes.get(button) ?? this.findEllesmereShape(button) ?? ownShape ?? (this.isRoundByName(button) ? "Circle" : undefined)
        );
    }

    private findEllesmereShape(button: ActionButton): ButtonShape | undefined {
        this.ellesmereButtons ??= findEllesmereButtons();
        return this.ellesmereButtons !== undefined ? readEllesmereShape(this.ellesmereButtons, button) : undefined;
    }

    private isRoundByName(button: ActionButton): boolean {
        if (this.roundPrefixes.length === 0) return false;
        const name = attempt(() => button.GetName());
        return type(name) === "string" && this.roundPrefixes.some((prefix) => string.sub(name!, 1, prefix.length) === prefix);
    }

    private setShape(button: ActionButton, shape: ButtonShape | undefined): void {
        if (shape !== undefined) this.shapes.set(button, shape);
        else this.shapes.delete(button);
    }

    /** Lets a spell count as on the bars when it can light up somewhere else (an icon of the Cooldown Manager). */
    useOtherPlaces(isThere: (this: void, spellId: number) => boolean): void {
        this.isThereElse = isThere;
    }

    isInOtherPlace(spellId: number | undefined): boolean {
        return spellId !== undefined && this.isThereElse?.(spellId) === true;
    }

    /** Was the button registered (as an action button or a stance button)? */
    isRegistered(button: ActionButton): boolean {
        return this.bars.has(button) || this.stances.has(button);
    }

    /** The bar a registered button counts as; undefined for a button of no bar, and for a stance button. */
    findBar(button: ActionButton): number | undefined {
        const bar = this.bars.get(button);
        return bar !== undefined && bar > 0 ? bar : undefined;
    }

    /** The action buttons: every one, or those that count as the bar `bar`. */
    listActionButtons(bar?: number): ActionButton[] {
        const buttons: ActionButton[] = [];
        for (const [button, buttonBar] of this.bars) if (bar === undefined || buttonBar === bar) buttons.push(button);
        return buttons;
    }

    /** The stance buttons, with the stance each stands for. */
    listStanceButtons(): [button: ActionButton, stance: number][] {
        const buttons: [ActionButton, number][] = [];
        for (const [button, stance] of this.stances) buttons.push([button, stance]);
        return buttons;
    }

    /** How many buttons were registered, stance buttons too. */
    countButtons(): number {
        return this.listActionButtons().length + this.listStanceButtons().length;
    }
}

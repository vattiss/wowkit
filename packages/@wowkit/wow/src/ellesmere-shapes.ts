// EllesmereUI's action buttons can take a shape of its own (a circle, a hexagon...), which they say nowhere a glow could
// read: EllesmereUI keeps the shape it applied to each button in its Action Bars module's table of the buttons. Its
// modules are in the `_ModuleNS` of its global: `EllesmereUI` in the suite, `EUICoreStandaloneActionBars` in the
// standalone Action Bars. The module is found by that table, whatever its name. Read as a glow is drawn, so a shape
// changed shows at the next glow; no EllesmereUI, or a table not as expected, says no shape.
import type { ButtonShape } from "./button-registry.service";
import { attempt } from "./utils/protected-call.utils";

/** The globals EllesmereUI's modules are found in: the suite's, the standalone Action Bars'. */
const CORE_NAMES = ["EllesmereUI", "EUICoreStandaloneActionBars"];

/** What EllesmereUI keeps of a button: the shape applied to it, if any. */
interface ButtonData {
    shapeApplied?: unknown;
    shapeName?: unknown;
}

/** EllesmereUI's table of its buttons, by the button. */
export type EllesmereButtons = LuaTable<ActionButton, ButtonData | undefined>;

/** EllesmereUI's table of its action buttons; undefined while no EllesmereUI with its Action Bars is loaded. */
export function findEllesmereButtons(): EllesmereButtons | undefined {
    for (const name of CORE_NAMES) {
        const buttons = attempt(findButtonsIn, (_G as unknown as Record<string, unknown>)[name]);
        if (buttons !== undefined) return buttons;
    }
    return undefined;
}

/** The table of the buttons in the modules of one of EllesmereUI's globals; undefined for none. */
function findButtonsIn(this: void, core: unknown): EllesmereButtons | undefined {
    const modules = type(core) === "table" ? (core as { _ModuleNS?: unknown })._ModuleNS : undefined;
    if (type(modules) !== "table") return undefined;
    for (const [, module] of pairs(modules as object)) {
        const buttons = type(module) === "table" ? (module as { _eabFD?: unknown })._eabFD : undefined;
        if (type(buttons) === "table") return buttons as EllesmereButtons;
    }
    return undefined;
}

/** The shape EllesmereUI applied to the button: a circle round, any other square; undefined for none applied. */
export function readEllesmereShape(buttons: EllesmereButtons, button: ActionButton): ButtonShape | undefined {
    const data = attempt(() => buttons.get(button));
    if (type(data) !== "table" || data!.shapeApplied !== true || type(data!.shapeName) !== "string") return undefined;
    return data!.shapeName === "circle" ? "Circle" : "Square";
}

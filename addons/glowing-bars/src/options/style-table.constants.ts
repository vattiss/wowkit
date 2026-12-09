// The size, the columns and the colors of the table of looks.
import type { Rgb } from "@wowkit/wow";

export const WINDOW_NAME = "GlowingBarsLooks";
/** The settings window, which takes turns with the table in one place. */
export const OPTIONS_WINDOW_NAME = "GlowingBarsOptions";
export const WINDOW_HEIGHT = 556;
export const ROW_HEIGHT = 36;
export const ICON_SIZE = 30;
/** Every second row is tinted bronze, the color of the classic interface. */
export const STRIPE_COLOR: Rgb = [0.85, 0.62, 0.3];
export const STRIPE_ALPHA = 0.14;
export const BRONZE_TEXT: Rgb = [0.78, 0.62, 0.42];
export const HEADER_HEIGHT = 24;
/** The line under the add row that says what to enter, up to two lines of small text. */
export const ADD_TIP_HEIGHT = 28;
export const ADD_TIP_WIDTH = 620;
/** The small heading of a type in the list of spells. */
export const TYPE_HEADING_HEIGHT = 20;
/** A column of the table: where it starts, from the left of a row, and how wide it is. */
export interface Column {
    x: number;
    width: number;
}

/**
 * The columns, side by side. The spell's name and its type read from the left of their column; every other control is
 * centered in its column, under its header, so the two check box columns line up the same way.
 */
export const COLUMN = {
    icon: { x: 4, width: 34 },
    name: { x: 38, width: 146 },
    type: { x: 184, width: 86 },
    id: { x: 270, width: 90 },
    color: { x: 360, width: 56 },
    glowPercent: { x: 416, width: 60 },
    message: { x: 476, width: 66 },
    messageLook: { x: 542, width: 46 },
    sound: { x: 588, width: 130 },
    repeat: { x: 718, width: 62 },
    when: { x: 780, width: 108 },
    glowTime: { x: 888, width: 76 },
    animation: { x: 964, width: 130 },
    glowOn: { x: 1094, width: 76 },
    talentTree: { x: 1170, width: 72 },
    belowLimits: { x: 1242, width: 56 },
    enabled: { x: 1298, width: 66 },
    actions: { x: 1364, width: 72 },
} satisfies { [name: string]: Column };

/** The columns of the Basic view: the ones everybody needs. The others keep working, unseen. */
export const BASIC_COLUMN = {
    icon: COLUMN.icon,
    name: COLUMN.name,
    type: COLUMN.type,
    color: { x: 270, width: 56 },
    message: { x: 326, width: 66 },
    sound: { x: 392, width: 130 },
    belowLimits: { x: 522, width: 56 },
    enabled: { x: 578, width: 66 },
    actions: { x: 644, width: 72 },
} satisfies { [name: string]: Column };

/**
 * Where the columns of a view are. The Below column keeps its place on every tab, empty where no row has a limit (its header
 * is left out then): the window and the names keep one size whichever tab is shown.
 */
export function findColumns(isAdvanced: boolean): { [name in keyof typeof COLUMN]?: Column } & typeof BASIC_COLUMN {
    return isAdvanced ? COLUMN : BASIC_COLUMN;
}

/** A row is as wide as its columns. */
export const TABLE_WIDTH = COLUMN.actions.x + COLUMN.actions.width;
export const TABLE_LEFT = 28;

/** The window around a table this wide: a margin inside its border on the left, the scroll bar on the right. */
export function findWindowWidth(tableWidth: number): number {
    return TABLE_LEFT + tableWidth + 34;
}

/** The window in the Basic view, the same whether it shows the Below column or not; the settings window is as large. */
/** The rows of the Basic view are this wide; a tab with no table (the sounds, the help) is too, in either view. */
export const BASIC_TABLE_WIDTH = BASIC_COLUMN.actions.x + BASIC_COLUMN.actions.width;
export const BASIC_WINDOW_WIDTH = findWindowWidth(BASIC_TABLE_WIDTH);

/** Where a control of this width starts to sit in the middle of its column. */
export function findCenteredX(column: Column, controlWidth: number): number {
    return column.x + (column.width - controlWidth) / 2;
}
/** The gear of a row (its message's, its rules'), the game's own art; dim until the player changed something in it. */
export const GEAR_TEXTURE = "Interface\\Buttons\\UI-OptionsButton";
/** The warning icon of the table: a rule set's note, a spell to check. */
export const ALERT_ICON = "Interface\\DialogFrame\\UI-Dialog-Icon-AlertNew";
export const GEAR_SIZE = 20;
export const GEAR_DIM_ALPHA = 0.45;
/** The name of an overridden spell, against the gray of one that follows its type. */
export const OVERRIDDEN_COLOR: [number, number, number] = [1, 0.82, 0];
/** The window border: the silver dialog art, tinted bronze. */
export { BORDER_COLOR } from "@wowkit/ui";

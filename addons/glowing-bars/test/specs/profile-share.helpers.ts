// Sharing a profile as a string (issue #93): a priest whose Profiles window is open, the string exported from it, and one
// pasted into it, taken in either way.
import { createWorld, playAs, PRIEST, type FakeFrame, type World } from "@wowkit/test-kit";
import { openProfilesWindow } from "./profiles.helpers";

export type Profiles = Record<string, Record<string, unknown> | undefined>;

/** This priest's own profile, as the account keeps it. */
export const OWN_PROFILE = "Me - Forever (Human Priest)";

export function readProfiles(world: World): Profiles {
    return ((world.getAccountSaved() as { profiles?: Profiles } | undefined)?.profiles ?? {}) as Profiles;
}

/** A priest with these settings saved, the account holding these profiles too; the Profiles window open. */
export function openShare(saved: Record<string, unknown> = {}, otherProfiles: Profiles = {}): World {
    const world = createWorld((state) => {
        playAs(state, PRIEST);
        state.accountSaved = { profiles: { ...otherProfiles } };
    }, saved);
    world.advance(1);
    openProfilesWindow(world);
    return world;
}

/** Exports the profile; the string the box shows. */
export function exportString(world: World): string {
    world.setOption("exportProfile", undefined);
    return world.frames.find((frame) => frame.frameType === "EditBox" && frame.text?.startsWith("GB1:") === true)?.text ?? "";
}

/** The data a string holds, read as the addon reads it (the test kit's encoding keeps the table itself). */
export function readData(text: string): Record<string, unknown> | undefined {
    const [token] = string.match(text, "^GB1:(.*)$");
    return token !== undefined ? (C_EncodingUtil.DeserializeCBOR(token) as Record<string, unknown> | undefined) : undefined;
}

/** A string of this data, as an export would make it. */
export function makeString(data: unknown): string {
    return `GB1:${C_EncodingUtil.SerializeCBOR(data)}`;
}

/** Is the frame on the screen: shown, and every frame it is in too (a question closed hides its box with it)? */
function isOnScreen(frame: FakeFrame | undefined): boolean {
    for (let each = frame; each !== undefined; each = each.parent) if (!each.isShown) return false;
    return true;
}

/** Says yes (or Cancel) to the Profiles window's question with this button, if it is asking on the screen. */
export function answer(world: World, text: string): void {
    const box = world.frames.find((frame) => frame.name === "GlowingBarsProfilesQuestion");
    const button = world.frames.find((frame) => frame.parent === box && frame.text === text && isOnScreen(frame));
    button?.scripts.OnClick!(button);
}

/** The words of the Profiles window's question on the screen; empty while it asks nothing. */
export function readQuestion(world: World): string {
    const box = world.frames.find((frame) => frame.name === "GlowingBarsProfilesQuestion");
    if (!isOnScreen(box)) return "";
    return box?.fontStrings.find((text) => (text.text ?? "").includes("?"))?.text ?? "";
}

/** Pastes the string and imports it into this profile, saying yes to the question. */
export function importIntoMine(world: World, text: string): void {
    world.setOption("importString", text);
    world.setOption("importInto", undefined);
    answer(world, "Import");
}

/** Pastes the string and imports it as a profile of its own, saying yes; the question of using it now is left open. */
export function importAsNew(world: World, text: string): void {
    world.setOption("importString", text);
    world.setOption("importNew", undefined);
    answer(world, "Import");
}

export const saysDamaged = (world: World) => world.chat.some((line) => line.includes("not a Glowing Bars profile string"));

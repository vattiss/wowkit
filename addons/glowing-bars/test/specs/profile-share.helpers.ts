// Sharing a profile as a string (issue #93): a priest whose Profiles window is open, the string exported from it, and one
// pasted into it, taken in either way.
import { createWorld, playAs, PRIEST, type World } from "@wowkit/test-kit";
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

/** Pastes the string and imports it into this profile, saying yes to the question. */
export function importIntoMine(world: World, text: string): void {
    world.setOption("importString", text);
    world.setOption("importInto", undefined);
    const box = world.frames.find((frame) => frame.name === "GlowingBarsProfilesQuestion");
    const yes = world.frames.find((frame) => frame.parent === box && frame.text === "Import" && frame.isShown);
    yes?.scripts.OnClick!(yes);
}

/** Pastes the string and imports it as a profile of its own. */
export function importAsNew(world: World, text: string): void {
    world.setOption("importString", text);
    world.setOption("importNew", undefined);
}

export const saysDamaged = (world: World) => world.chat.some((line) => line.includes("not a Glowing Bars profile string"));

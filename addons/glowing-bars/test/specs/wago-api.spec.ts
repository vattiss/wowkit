// GlowingBarsAPI, what WagoUI calls to put the addon's profiles in its UI packs (its Implementation Guide): profiles exported
// by name, imported under a name and made the character's, all without a reload (WagoUI reloads once, after every addon).
import { createWorld, describe, expect, it, playAs, PRIEST, type World } from "@wowkit/test-kit";
import { exportString, makeString, openShare, OWN_PROFILE, readData, readProfiles, type Profiles } from "./profile-share.helpers";

interface Api {
    ExportProfile(key: string): string | undefined;
    ImportProfile(text: unknown, key: string): boolean;
    DecodeProfileString(text: unknown): { name: string; settings: Record<string, unknown> } | undefined;
    SetProfile(key: string): void;
    GetProfileKeys(): Record<string, boolean>;
    GetProfileAssignments(): Record<string, string>;
    GetCurrentProfileKey(): string;
    OpenConfig(): void;
    CloseConfig(): void;
}

const readApi = () => (_G as unknown as { GlowingBarsAPI: Api }).GlowingBarsAPI;

/** A priest with these settings, the account holding these profiles too. */
function login(saved: Record<string, unknown> = {}, otherProfiles: Profiles = {}): World {
    const world = createWorld((state) => {
        playAs(state, PRIEST);
        state.accountSaved = { profiles: { ...otherProfiles } };
    }, saved);
    world.advance(1);
    return world;
}

const readProfileName = (world: World) => (world.getSavedSettings() as { profileName?: string } | undefined)?.profileName;

describe("GlowingBarsAPI", () => {
    it("exports this character's profile and another by name, and nothing for an unknown one", () => {
        login({ messageSize: 110 }, { Raid: { messageSize: 130 } });
        const api = readApi();
        expect((readData(api.ExportProfile(OWN_PROFILE)!)?.settings as { messageSize?: number }).messageSize).toBe(110);
        expect(readData(api.ExportProfile("Raid")!)?.name).toBe("Raid");
        expect((readData(api.ExportProfile("Raid")!)?.settings as { messageSize?: number }).messageSize).toBe(130);
        expect(api.ExportProfile("Nothing")).toBe(undefined);
    });

    it("imports a string under the name given and puts the character on it, without a reload", () => {
        const world = login({ messageSize: 110 });
        const text = makeString({ kind: "GlowingBarsProfile", format: 1, name: "Pack", settings: { messageSize: 140 } });
        expect(readApi().ImportProfile(text, "Wago Pack")).toBe(true);
        expect(readProfiles(world)["Wago Pack"]?.messageSize).toBe(140);
        expect(readApi().GetCurrentProfileKey()).toBe("Wago Pack");
        expect(readProfileName(world)).toBe("Wago Pack");
        expect(world.state.reloads).toBe(0);
    });

    it("replaces a profile of the same name", () => {
        const world = login({}, { Raid: { messageSize: 130 } });
        const text = makeString({ kind: "GlowingBarsProfile", format: 1, name: "Raid", settings: { messageSize: 90 } });
        expect(readApi().ImportProfile(text, "Raid")).toBe(true);
        expect(readProfiles(world).Raid?.messageSize).toBe(90);
    });

    it("refuses a string that is not one, or a newer one, and changes nothing", () => {
        const world = login({}, { Raid: { messageSize: 130 } });
        const newer = makeString({ kind: "GlowingBarsProfile", format: 2, name: "X", settings: {} });
        for (const text of ["nonsense", "GB1:", newer, 42]) {
            expect(readApi().ImportProfile(text, "Raid")).toBe(false);
            expect(readApi().DecodeProfileString(text)).toBe(undefined);
        }
        expect(readProfiles(world).Raid?.messageSize).toBe(130);
        expect(readApi().GetCurrentProfileKey()).toBe(OWN_PROFILE);
    });

    it("decodes a string into its name and settings", () => {
        login();
        const text = makeString({ kind: "GlowingBarsProfile", format: 1, name: "Pack", settings: { messageSize: 140 } });
        expect(readApi().DecodeProfileString(text)?.name).toBe("Pack");
        expect(readApi().DecodeProfileString(text)?.settings.messageSize).toBe(140);
    });

    it("switches profiles and lists them, and who is on which", () => {
        const world = login({}, { Raid: { messageSize: 130 } });
        expect(readApi().GetProfileKeys()).toEqual({ [OWN_PROFILE]: true, Raid: true });
        readApi().SetProfile("Raid");
        expect(readApi().GetCurrentProfileKey()).toBe("Raid");
        expect(readApi().GetProfileAssignments()).toEqual({ "Me - Forever": "Raid" });
        expect(world.state.reloads).toBe(0);
    });

    it("opens and closes the settings window", () => {
        const world = login();
        const isOpen = () => world.frames.find((frame) => frame.name === "GlowingBarsOptions")?.IsVisible() === true;
        readApi().OpenConfig();
        world.advance(1);
        expect(isOpen()).toBe(true);
        readApi().CloseConfig();
        expect(isOpen()).toBe(false);
    });

    it("exports what the Profiles window imports, and imports what it exports", () => {
        const window = openShare({ messageSize: 115 });
        const fromWindow = exportString(window);
        expect(readApi().ImportProfile(fromWindow, "Copy")).toBe(true);
        expect(readProfiles(window).Copy?.messageSize).toBe(115);
        expect(readData(readApi().ExportProfile("Copy")!)?.settings).toEqual(readData(fromWindow)?.settings);
    });
});

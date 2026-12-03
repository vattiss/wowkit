// GlowingBarsAPI: the functions WagoUI calls to put Glowing Bars in its UI Packs, as its Implementation Guide asks (the
// LibAddonProfiles of methodgg/Wago-Creator-UI). A pack's creator exports profiles by name; a player's import saves one by
// name and puts the character on it. None of them reloads: WagoUI reloads once, after every addon of the pack, and the
// settings take effect then, as after the Profiles window. The strings are the Profiles window's own ("GB1:"), each way.
import type { OnAddonLoaded } from "@wowkit/core";
import { setGlobal } from "@wowkit/wow";
import type { OptionsService } from "@wowkit/ui";
import { ProfileShare, type SharedProfile } from "../settings/profile-share";
import type { AddonSettingsService } from "../settings/settings.interface";

/** The global the API is found by. */
const API_NAME = "GlowingBarsAPI";

/** The API as WagoUI calls it (with a colon: each gets the table itself first). */
interface WagoApi {
    ExportProfile(this: WagoApi, profileKey: string): string | undefined;
    ImportProfile(this: WagoApi, profileString: string, profileKey: string): boolean;
    DecodeProfileString(this: WagoApi, profileString: string): SharedProfile | undefined;
    SetProfile(this: WagoApi, profileKey: string): void;
    GetProfileKeys(this: WagoApi): { [profileKey: string]: boolean };
    GetProfileAssignments(this: WagoApi): { [character: string]: string };
    GetCurrentProfileKey(this: WagoApi): string;
    OpenConfig(this: WagoApi): void;
    CloseConfig(this: WagoApi): void;
}

export class WagoApiService implements OnAddonLoaded {
    private readonly share: ProfileShare;

    constructor(
        private readonly settings: AddonSettingsService,
        private readonly options: OptionsService,
    ) {
        this.share = new ProfileShare(settings);
    }

    /** Once the settings are read: before, no profile is known. */
    onAddonLoaded(): void {
        setGlobal(API_NAME, this.createApi());
    }

    private createApi(): WagoApi {
        const { share, settings, options } = this;
        const readShared = (text: string) => {
            const shared = share.readImport(type(text) === "string" ? text : "");
            return shared === "damaged" || shared === "newer" ? undefined : shared;
        };
        return {
            // Any profile by name, not only the active one
            ExportProfile(profileKey) {
                return share.buildExport(profileKey);
            },
            // Saved under that name (one of it replaced), and made this character's; false for a string that cannot be taken in
            ImportProfile(profileString, profileKey) {
                const shared = readShared(profileString);
                return shared !== undefined && type(profileKey) === "string" && share.saveAsNamed(shared, profileKey);
            },
            DecodeProfileString(profileString) {
                return readShared(profileString);
            },
            SetProfile(profileKey) {
                share.useImported(profileKey);
            },
            GetProfileKeys() {
                const keys: { [profileKey: string]: boolean } = {};
                for (const name of settings.listProfileNames()) keys[name] = true;
                return keys;
            },
            GetProfileAssignments() {
                return settings.listProfileAssignments();
            },
            GetCurrentProfileKey() {
                return settings.getProfileName();
            },
            OpenConfig() {
                options.open();
            },
            CloseConfig() {
                options.hide();
            },
        };
    }
}

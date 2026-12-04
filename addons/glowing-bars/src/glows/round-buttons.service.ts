// Which buttons get the round glow (a setting): the round ones only, by default; those and ConsolePort's crossbar buttons
// (CPB_...), which are round and put a round glow of their own on them, but say no shape the glow can take; or every
// button, for a UI whose round buttons say no shape at all.
import { OnEvent, type OnFirstLogin } from "@wowkit/core";
import type { ButtonRegistryService } from "@wowkit/wow";
import type { AddonSettingsService } from "../settings/settings.interface";

/** The start of the names of ConsolePort's crossbar buttons. */
const CONSOLEPORT_PREFIX = "CPB_";

export class RoundButtonsService implements OnFirstLogin {
    constructor(
        private readonly settings: AddonSettingsService,
        private readonly registry: ButtonRegistryService,
    ) {}

    onFirstLogin(): void {
        this.applySetting();
    }

    /** The setting changed (the glows are drawn again for it). */
    @OnEvent("setting.changed")
    applyChangedSetting(key: string): void {
        if (key === "roundGlowOn") this.applySetting();
    }

    private applySetting(): void {
        const choice = this.settings.get("roundGlowOn");
        this.registry.useRoundPrefixes(choice === "consolePort" ? [CONSOLEPORT_PREFIX] : []);
        this.registry.useRoundForAll(choice === "all");
    }
}

// Putting the addon together, what is called from outside the windows (see addon.ts): a file of its own, as addon.ts is full.
import type { Addon } from "@wowkit/core";
import { OptionsService } from "@wowkit/ui";
import { WagoApiService } from "./api/wago-api.service";
import { MinimapButtonService } from "./options/minimap-button.service";
import { TableCommand } from "./options/table-command";
import { OPTIONS_WINDOW_NAME } from "./options/style-table.constants";
import type { StyleTableService } from "./options/style-table.service";
import type { RemindersPage } from "./options/reminders.page";
import type { WelcomeService } from "./options/welcome.service";
import type { Texts } from "./addon";

/** The settings window, the /gb slash command, the minimap button, and the API WagoUI calls to put the addon's profiles in its UI packs. */
export function makeCommands(addon: Addon, texts: Texts, table: StyleTableService, page: RemindersPage, welcome: WelcomeService): void {
    const options = addon.register(new OptionsService(texts.messages, OPTIONS_WINDOW_NAME, page));
    addon.register(new TableCommand(table, options, texts.messages, texts.locale));
    addon.register(new MinimapButtonService(table, options, welcome, texts.settings, texts.locale, texts.messages));
    addon.register(new WagoApiService(texts.settings, options));
}

// Putting the addon together, what is called from outside the windows (see addon.ts): a file of its own, as addon.ts is full.
import type { Addon } from "@wowkit/core";
import type { OptionsService } from "@wowkit/ui";
import { WagoApiService } from "./api/wago-api.service";
import { TableCommand } from "./options/table-command";
import type { StyleTableService } from "./options/style-table.service";
import type { Texts } from "./addon";

/** The /gb slash command, and the API WagoUI calls to put the addon's profiles in its UI packs. */
export function makeCommands(addon: Addon, texts: Texts, table: StyleTableService, options: OptionsService): void {
    addon.register(new TableCommand(table, options, texts.messages, texts.locale));
    addon.register(new WagoApiService(texts.settings, options));
}

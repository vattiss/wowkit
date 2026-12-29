# options/

The addon's settings window, in tabs, and the table of looks. Like `packages/@wowkit/wow/src/`, this folder may call the
game, because windows are the game's. The game's own Settings panel only has a small page with a button to the window:
its rows are shared by all its pages, and drawing the settings there carried the addon's taint to the game's action bar
settings (`docs/forever-quirks.md`).

| File | What it builds |
|---|---|
| `reminders.page.ts` | The page (an `OptionsPage` of `@wowkit/ui`): its tabs, in order Welcome, What's New, General, Reminders, Cooldown Manager, Bars, Messages and Help, and their words. |
| `welcome-tab.ts`, `welcome.service.ts`, `scan-report.ts` | The Welcome tab: the greeting, the scan of the action bars (on a click, its result kept, with a report to copy), the choice about Blizzard's Cooldown Manager and the settings new players trip over. It opens by itself once on each character, and once more on one that has not seen the choice; What's New waits for it. |
| `whats-new.service.ts`, `whats-new-notes.ts` | The What's New tab: the versions on the left, the notes of the one picked on the right, and whether the tab opens by itself after a minor or major release with something new. |
| `profiles-window.service.ts` | The Profiles window, opened at the top left of the settings: the active profile (switched to any, shared by the characters on it, who are named), copy from another, reset, delete, and the profile new characters start on. What changes the settings asks first, then reloads the interface. |
| `profile-name-rows.ts` | The Profiles window's rows that name profiles: a new one (empty or a copy of the active one), and the active one renamed for every character on it. |
| `profile-share-rows.ts` | The Profiles window's Share rows: this profile exported as a string to copy, and a pasted one imported into this profile or as a profile of its own, after a summary of what it changes (`settings/profile-share.ts`). |
| `added-spells-window.service.ts` | The Added spells window, opened at the top left of the table: the spells of `character-spells.section.ts`, with the table again at its top left. |
| `character-spells.section.ts` | The Added spells window's tab: every spell added on a character of the account, once. Add and Remove change this character's list (removing the last one's asks first); Characters lists the characters that have it, and deletes it from all of them. |
| `talent-tree-names.ts` | The talent trees' words in the table (the Talent column, the proc rules' My talent tree): the names the client gives, in the player's language, "Tree 2" where it gives none; a long name cut short for a narrow button. |
| `weapon.section.ts`, `glows.section.ts`, `animation.section.ts` | Parts of the tabs: the weapon buff to keep up, whether the ready cooldowns glow as a fight starts, the round buttons' animation. |
| `cooldown-manager.section.ts` | How far the addon may use Blizzard's Cooldown Manager (on the Cooldown Manager tab, and as radio choices on the Welcome tab: it counts at once, a Reload button makes it work at once), which of its windows show, and Repair Hidden Windows. |
| `bars.section.ts`, `cooldown-windows.constants.ts` | Which bars glow and which are faded until they glow: the eight bars, the Stance Bar and, under their own subtitle, each window of the Cooldown Manager. |
| `custom-sounds-section.ts` | The Custom sounds section of the table: the folders in AddOns with sounds of the player's own, and how many each has. |
| `style-table.service.ts`, `style-rows.service.ts`, `style-row-layout.ts`, `style-window.service.ts`, `table-command.ts` | The table of looks: a window with a row for each type of reminder and each spell of the class: color, glow %, message, sound. The rows are plain lists; the window draws them. `/gb` and `/gb table` open it, `/gb settings` the settings; neither opens in a fight, and both close when one starts. |
| `id-tooltip.service.ts` | The spell IDs in the spell and item tooltips (by default only while the table is open; two switches on the General tab), to add a spell by its ID in the table. |
| `reminder-controls.service.ts` | The controls every reminder has, in this addon's words: a switch. Built on the controls of `@wowkit/ui`. |

The window, its tabs and controls, and the registration of its small page are in `@wowkit/ui`; `addon.ts` makes them with
this addon's texts.

The page only reads and changes settings (`change`); whoever cares reacts to `setting.changed`.

# Glowing Bars

**Your action bars light up for what you forgot.** No window, no bars of its own: the button you should press glows, right where you would press it anyway. Made for World of Warcraft: Forever.

[**Video**](https://www.youtube.com/watch?v=SRTQNBTOY_A)

## 🎮 Now with gamepad support (alpha)

Play with a controller? The glows also show on **Forever's own gamepad bars**, the class button included. Round buttons get a round glow of their own, with their own animation setting. It's new, so please tell me what you see.

## 🧩 Works with the following UI addons

**Bartender4**, **Dominos** and **EllesmereUI**: the glows show on their buttons too, their stance bar included. Their bar 1 to 8 counts as Action Bar 1 to 8, so the bar switches and the faded bars work on them as well.

Using another bar addon? Its buttons are detected automatically. Not sure it sees yours? Click **Scan** on the Welcome tab of **/gb settings**.

## ✨ What glows

*   **Missing buffs**: Fortitude, Mark of the Wild, Arcane Intellect, aspects, paladin auras, armors, also on party and raid members out of combat
*   **Weapon buffs**: shaman imbues, rogue poisons and warlock stones
*   **Paladin seals**: the seal you used last, in a fight
*   **Gathering**: Find Minerals, Find Herbs or Find Treasure, when no tracking is on
*   **Cooldowns that are back**: Recklessness, Rapid Fire, Innervate, racials and more, when they're ready again in a fight
*   **Early reminders**: set **Before** on a cooldown to start its glow, message and sound early, for example `0.7s` before it returns
*   **Procs**: Overpower, Revenge, Execute, Riposte, Hammer of Wrath and more, while you can use them
*   **Old ranks**: a spell on your bars at a lower rank than one you know
*   **Low reagents and low stock**: the reagents of your group buffs, and any item you add
*   **Your own picks**: add any spell, elixir, food or trinket by its ID

In combat the game hides your buffs from addons, so Glowing Bars reads them from Blizzard's Cooldown Manager and remembers what you cast.

## 👋 Getting started

On your first character, the settings window opens on its **Welcome** tab: a **Scan** shows which buttons the addon finds, and you choose how it may use Blizzard's Cooldown Manager. Tick the box at its bottom to have it open on your other new characters too.

*   **/gb** opens the table of every reminder
*   **/gb settings** opens the settings window

## 🎨 Make it yours

In the **/gb** table, every reminder type, and every spell of your class, can have its own color, glow strength, message, sound, animation and timing, and can be switched off. In the settings window you choose which bars glow, which bars stay faded until they glow, how the messages look, and more. Your own sounds can be added too.

Playing several characters? **Profiles** (top left of the settings) lets them share one setup: switch a character to any profile, start a new one, rename it, or pick the profile new characters start on. Got your class set up just right? Export it as a string to share with friends or keep as a backup, and import one back.

Macros glow for the spell they show with #showtooltip, and for every spell they cast without it.

## 💬 Feedback

Found a bug or want a spell on a list? Leave a comment here or open an issue on [GitHub](https://github.com/vattiss/wowkit/issues). If buttons don't glow, the **Scan** on the Welcome tab gives you a report to send.

Making a UI addon? Your action buttons can glow too: see the [Glowing Bars API](https://vattiss.github.io/wowkit/glowing-bars-api).

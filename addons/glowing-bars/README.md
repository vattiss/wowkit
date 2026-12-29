# Glowing Bars

A World of Warcraft: Forever addon (TOC `16001`) that lights up your action bars. No window and no bars of its own: the
button you should press anyway glows. It replaces Buff Reminder, Rank Reminder and Reagent Reminder, and retires Know
Your Rotation.

- **Missing buffs**: every missing buff of your class list (Fortitude, Mark of the Wild, aspects, paladin auras,
  armors...) glows on its action button, all at once (one per group). Of a group (one aspect, one aura, one armor) any
  member counts. In combat, when the client hides auras, buffs you saw or cast are remembered.
- **Weapon buffs**: shaman imbues, rogue poisons (per hand) and warlock stones glow when missing or about to run out
  (30 s).
- **Paladin seals**: in a fight (by default) with no seal up, the seal you used last glows (gold), already 1.5 seconds before it runs out. Before you have used one: the seal of your main talent
  tree (Holy Wisdom, Prot Righteousness, Ret Command), else the first on your bars. The game hides auras in combat,
  so a seal counts for its 30 seconds from your cast.
- **Gathering**: a miner or a herbalist with no tracking on sees Find Minerals or Find Herbs glow (turquoise), and a
  dwarf Find Treasure. Any tracking
  counts, so a hunter tracking beasts is left alone.
- **Debuffs on your target** (Debuffs tab, off by default: switch it on in its Defaults row): with a living enemy targeted (by
  default), in the spell's range and the spell castable, a debuff of yours it lacks glows (purple). Hunters have Serpent
  Sting and Hunter's Mark there, priests Shadow Word: Pain, warlocks Corruption and Curse of Agony; add more by their Spell
  ID. Only the enemy is looked at, never you. The game hides a target's debuffs in combat, so a cast counts on that enemy
  for as long as the debuff lasts: learned from its aura when the game shows it, else 15 seconds for Serpent Sting, 2
  minutes for Hunter's Mark, 18 for Shadow Word: Pain and Corruption, 24 for Curse of Agony. Each enemy keeps its own; a
  dispel, a resist or an immune enemy is not seen.
- **Not on your bars**: a message names missing buffs you have learned but put on no action bar.
- **Party buffs** (out of combat): a group member in range who misses one of your buffs (Fortitude, Mark of the Wild,
  Arcane Intellect for mana users, your blessing) makes its button glow; the message names them (their number past five).
  - **Party and raid**: each has its own switch. Off, only your own buffs are watched (a buff someone else cast on you
    counts).
  - **Group versions**: when enough miss the buff (you counted, but never you alone) and the reagent is in your bags, Prayer of Fortitude,
    Gift of the Wild or Arcane Brilliance glows instead. How many is yours to set, 1 to 5, for a party (2 by default)
    and for a raid (1 by default).
  - **Paladins**: each class gets the blessing you last gave it; before that, Wisdom for casters and healers, Kings or
    Might for the rest. A Greater Blessing when enough of a class miss it, by the same setting. In a raid only the
    classes you buffed there.
- **Reagents**: the group buff on your action bar (Prayer of Fortitude, Gift of the Wild...) glows, quietly, while its
  reagent runs low (below 10 by default, a paladin's Symbol of Divinity for Divine Intervention below 5; set in the Below column of the table). A mage's
  conjure spell of a mana gem (Agate, Jade, Citrine, Ruby) glows the same way while that gem is not in the bags; in a town or an inn a message on the
  screen names the reagents. Its When can also keep the glow to a town, or bring the message anywhere. Each group buff
  has a row of its own in the table, named after its reagent (`Symbol of Kings (Greater Blessing of Kings)`), with its own
  look, switch and limit; a spell you add as `Low reagent` (by its Spell ID) is named the same way.
- **Low stock**: add any item by its Item ID (arrows, drinks, candles) as `Low stock` in the table. Below 20 (set in the Below column,
  for all items or for each one) a message on the screen says how many are left, and if the item is on a bar, its button glows too, even at none.
- **Early cooldown reminders**: in `/gb` → Cooldowns, set **Before** on a ready or utility cooldown to start its glow,
  message and sound early. Enter `0.7s` for seven tenths of a second before it returns. The reminder starts once,
  without a second alert at zero. Leave it blank for the usual timing, or set a time under Defaults for the type.
- **Ready cooldowns**: in a fight, an important cooldown of your class (Recklessness, Rapid Fire, Adrenaline Rush,
  Innervate...) or of your race (Blood Fury, Stoneform, Desperate Prayer...) glows when it is ready again after you used
  it, or after it was running as the fight began: for 3 seconds by default (its Glow time in the table: 1, 2, 5, 10 seconds, or until you press it). If you like, the ready
  ones glow as a fight starts too (In combat + start), a reminder to use them. Out of
  combat they glow only if you set their When to Always or Out of combat. The list is a default you can switch off spell by spell. When the client hides a
  cooldown in combat, the addon remembers the one it saw or started with a cast.
- **Utility cooldowns**: the cooldowns of between fights, a type of their own: the racials Cultivation (Tauren), Cannibalize (Undead), Rapid Regeneration (Troll), and the Skyborne's Read
  Leyline, Skysight and Walk on Air; also the shaman's Astral Recall, and the Hearthstone on a bar. Each glows once as it is
  ready, anywhere, for 3 seconds by default; the type's row in the table sets them all at once.
- **Procs**: Overpower and Revenge glow in any stance; the others glow while the game says they can be used: Overpower, Revenge, Execute, Victory Rush, Riposte,
  Counterattack, Mongoose Bite, Hammer of Wrath.
- **Proc rules** (beta, Procs tab: switch on Use advanced proc rules): each proc row glows by rule sets, set with its
  gear. A row is a spell or an item (added by its ID, name or link, shift-clicked or dragged in), with a name if you
  like, so one spell can have several rows, each with its own look: `Fire Blast (Heating Up)`. It glows while one of its
  rule sets holds; a rule set holds while all its conditions do, and `not` turns one round. The conditions: Usable,
  Spell off cooldown, Buff up, Buff stacks, My health, My mana, My energy, My rage, Target health, In range, Instant now,
  Free now, Target (a creature type), After block, dodge or parry, Target dodged, Combo points, My role, My stance or
  form; a row's Talent and When columns do the rest. In a fight the game hides health, mana, energy, rage and stacks:
  there the glow fades in where they fit (3 of them at most in a rule set). Each rule set can be switched off, or write
  to the chat what the game hides of it in a fight; a built-in row you changed has Defaults. The addon's rows come with
  it (Evocation and the mana gems at low mana, Fire Blast until Heating Up has 3 stacks, a Healthstone at low health);
  with a config already, the new ones are offered on the Procs tab. Old rules are converted once (Restore my old rules
  makes them again), and a proc's tooltip says why it glows.
- **Old ranks**: a spell on your action bars that is a lower rank than the one you know glows, quietly. A spell in a macro doesn't count.
- Quiet while dead, mounted or on a flight path, each with its own switch on the General tab (on by default), and, when switched on, resting in town.
- The glow runs around the button; in the table's Animation column, for each type or spell, it can be a clean line
  running around it instead (Blizzard's art of its rotation helper), breathe (stand still, as Blizzard's glow or its soft frame of a stealable buff,
  slowly fading out and in) or stand still, fading in and out only as it comes and goes. A round button cannot have a
  glow running around it: there circling breathes, or stands still, as the General tab of the settings says.
- Each of the eight action bars can be switched off, for example to have the glow only on a big bar of cooldowns next to
  your character. Each of them can also be faded until its buttons glow (50% by default), so such a bar shows only
  what is due.

Every type of reminder has the same four settings: the **color** of its glow and message, the **glow %**
(1 to 100 percent), whether a short **message** at the top of the screen says so, and a **sound**. Each also has a **glow time**: how long the glow and the message show once it is due
(1, 2, 3, 5 or 10 seconds; until done, the default, keeps them until you cast the buff or press the cooldown; the ready
cooldowns 3 seconds). And each can **repeat** every 5, 10, 30 or 60 seconds: the glow, the message and the sound come
again, for the glow time (off by default). And **when** it shows: Always, In combat, Out of combat, or only with a
living Enemy targeted (a shaman's shield glowing as you target a mob before the pull, say), Ally targeted (you count) or
Any targeted. In a fight Enemy targeted and Any targeted hold without a target too, so a lost target does not turn them off. A ready cooldown glows once, as it is ready while its When holds, and not again later for the same readiness;
its + start choices (Always + start, In combat + start, Out of combat + start) also as their time begins: a fight's start,
or for Out of combat its end. The targeted ones light it again with each new target. The low reagents and the low
stock can also be Alert in town, the low reagents' default: the glow anywhere, the message and the sound only in a town or an inn. Everything else shows always by default, but the ready cooldowns and the seals only in combat. The defaults: missing
buffs blue, weapon buffs orange, ready and utility cooldowns white, procs red, old ranks and low reagents yellow (and a quieter glow
than the others), low stock a quieter red. By default only the old ranks, the reagents and the low stock show a message; the buff messages (including the ones that name a
buff on no bar and the party members who miss one) are there to switch on. They are set in a table, and every spell of your class can have a look of its own in the same table.
It opens with `/gb` (or `/gb table`, or the Open Table button of the settings), in a Basic view with the main columns (the Advanced button at the top shows them all), and shows only the types your character has spells of. Its tabs split it: Buffs (missing buffs, weapon buffs, seals, trackings, totems gone), Debuffs (beta, under its switch), Cooldowns (ready and utility cooldowns), Procs, Consumables (low reagents and low stock), Old ranks, Sounds, and Help, which starts with what to add under which type (a sharpening stone as a Weapon buff, a trinket as a Ready cooldown...) and explains each column of the view and what it can be set to; the add row also says what belongs to the type picked; it opens on the tab it was on, and the add row offers the types of its tab. The spells of the lists you have not learned yet are left out; each tab where there are some has a Show unlearned spells switch (kept for each character), and the defaults set them all the same. A few spells have a default of their own (Shield Block shows in combat only); a change of their type reaches them too, and a line under the defaults then names them, with the warning icon: Reset on such a row gives it back its own default, and the line goes once none is left. The Below column is filled in only where a row has a limit to set (the Consumables tab); elsewhere it stays empty, so the columns keep their places from tab to tab. Its Enabled column
switches a whole type or a single spell on and off. There you can also fix the spell ID of a spell of the lists, and add
spells of your own by their ID, as any type but an old rank (those are found for every spell), a seal of Forever too; a type the game says is
wrong for the spell is refused or put right. To find a spell's ID, look at its tooltip while the table is
open (the General tab of the settings can show the IDs all the time, or never): every spell tooltip then shows its ID, and an elixir's, potion's, food's or drink's the spell it casts. Added as a missing buff, such an item glows only on its own button, under its own name in the table, and not when none is left; a food or drink stops glowing once you have its Well Fed buff. Like the other
settings, the looks are kept per character.

**Custom sounds**: make a folder in `Interface\AddOns`, next to the addon's folder (the name `GlowingBars_Sounds` is filled in for you), and put your files in it,
named `custom1`, `custom2` and so on, as `.ogg` or `.mp3`. On the Sounds tab of the table, enter how many there are: they are in the Sound list
as Sounds 1, Sounds 2 and so on. `Add folder` adds more folders in `AddOns`, whose sounds go by the folder's name (`Horns` is `Horns 1`, `GlowingBars_My_Sounds` is `My Sounds 1`). A short sound works best.

Settings (per character), in a window of the addon's own (`/gb settings`; *Options > AddOns > Glowing Bars* only has a
button to it): a Welcome tab (a scan of the bars, and how far the addon may use Blizzard's Cooldown Manager), What's New,
General (the spell IDs in the tooltips, by default only while the table is open, and the switches of the character), Reminders (the party buffs, the
weapon buff to keep up, when the cooldowns glow), Cooldown Manager, Bars (the action bars that glow and the faded ones),
Messages and Help. The window and the table don't open in a fight, and close when one starts. Blizzard's own action bars are supported, Forever's
gamepad bars, and Bartender4's, Dominos's, EllesmereUI's, ElvUI's and DaylightUI's bars (their bar N counts as Action Bar N;
EllesmereUI's bars 9 and 10 and ElvUI's bars of no Blizzard bar glow, but have no switch of their own; EllesmereUI's round buttons get
the round glow, also with its standalone Action Bars). *Round glow on* (General tab) also gives it to ConsolePort's
crossbar buttons, or to every button, for a UI whose round buttons don't say they are (Azerite).

**For UI addons** ([the whole guide](../../docs/glowing-bars-api.md)): an addon with action buttons of its own registers them with `GlowingBars.RegisterButton(button, bar)`,
`bar` being the Action Bar (1 to 8) the button counts as, for its switch and its fading, or `nil` for none. The button
keeps its action slot where Blizzard's do (`action`, as buttons made from `ActionBarButtonTemplate` or
LibActionButton-1.0 have it). A stance button has no slot: `GlowingBars.RegisterStanceButton(button, stance)` says
which stance (1 the first form, or a paladin's first aura) it stands for. A round button (a gamepad addon's) passes
`"Circle"` as a third argument to either, and gets a round glow instead of the square one. List `GlowingBars` in `## OptionalDeps`, so
the API is there when your addon loads:

```lua
if GlowingBars then
    for i = 1, 12 do GlowingBars.RegisterButton(_G["MyBarButton" .. i], 2) end
    for i = 1, GetNumShapeshiftForms() do GlowingBars.RegisterStanceButton(_G["MyStanceButton" .. i], i) end
end
```

**For profile managers**: `GlowingBarsAPI` is the API WagoUI's [LibAddonProfiles](https://github.com/methodgg/Wago-Creator-UI/blob/main/WagoUI_Libraries/LibAddonProfiles/ImplementationGuide.lua)
asks for (`ExportProfile`, `ImportProfile`, `SetProfile`, `GetProfileKeys` and the rest), called with a colon. Its strings are the
Profiles window's own. None of its functions reloads: the new settings take effect after the next `/reload`.

How the code is organised: [src/](src/addon.ts), and [docs/architecture.md](../../docs/architecture.md). The old
addons are in the history, at the tags `buff-reminder-v1.0.2`, `rank-reminder-v1.0.2`, `reagent-reminder-v1.0.2` and
`know-your-rotation-v1.0.2`.

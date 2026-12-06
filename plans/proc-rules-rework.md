# Plan: the proc rules, reworked (Glowing Bars)

Status: a plan for 4.10.0, nothing built. Issues: #103 (AND, NOT, compare), #104 (Is glowing), #110 (items). From a
design meeting of four reviews (game UX, game design, engineering, an average player), 2026-12-04, then reworked with
the lead.

## Why

Today a rule is one spell, one condition, Glow or No glow, a priority number and a group. AND is faked with priorities
and No glow rules; a backup is a second rule in a group named "backup"; the looks sit on another tab as rows that appear
and vanish with the groups; there are switches in three places. Stacks, health and mana (which the game hides in a
fight) live in four services of their own and can't be combined with anything. Two engines say the same thing twice.

The player's view: "I'd open this tab only when something annoys me, and I'd give up after ten minutes." Whatever we
build must be usable in that time, and must never glow wrong: a wrong glow in a fight is worse than none.

## The model

- **One row = one spell (or item) + an optional name**, on the Procs tab: "Fire Blast", "Fire Blast (Heating Up)". The
  same spell may be added more than once, under other names. (Today's groups, made visible and named by the player.)
- **Every row stands alone:** its own rule sets, its own settings (look, sound, message, when, every column), its own
  Enabled.
- **No order between rows, no logic between them.** Two rows of one spell that both hold both glow, each its own way,
  over each other: the player set it up so. Nothing ranks them.
- **A row's logic is one list, "Glowing when", of rule sets:**

  ```
  Glowing when:                                       (any of these: OR)
    In range AND not Heating Up 3 or more             (all of these: AND)
    Instant now
  ```

  - Inside a rule set: **AND**. Between rule sets: **OR**. The row glows when any of its rule sets holds.
  - **Every condition can be negated: NOT** in front of it ("not In range", "not Heating Up 3 or more"). An exception
    goes into the rule set it belongs to, so there is no second list and no "Not glowing" logic.
  - No rule set: the row doesn't glow.
- No priorities, no backups as a concept. A backup is simply a second rule set: "Shadow Trance is up" or "Instant now",
  whichever holds, one glow.

### Conditions

The conditions of today, and the new ones:

| Condition                               | Kind         | Today | Note                                           |
| --------------------------------------- | ------------ | ----- | ---------------------------------------------- |
| Usable                                  | readable     | yes   |                                                |
| Buff is up (mine, or any)               | readable     | yes   | in a fight through the Cooldown Manager        |
| Target is (creature type)               | readable     | yes   |                                                |
| After I blocked / dodged / parried      | readable     | yes   |                                                |
| After the target dodged (Overpower)     | readable     | yes   |                                                |
| Free, Instant now, In range             | readable     | yes   |                                                |
| My role                                 | readable     | yes   |                                                |
| ~~My talent tree~~                      | -            | yes   | goes: the row's Talent column does it          |
| Buff stacks (at least / below N)        | game-decided | yes   | "below" new                                    |
| My health, My mana, Target's health (%) | game-decided | yes   | "at least" new                                 |
| Stance or form                          | readable     | new   | to check in the game                           |
| Spell is ready / on cooldown            | readable     | new   | from the cooldown tracker                      |
| Combo points (at least N)               | readable?    | new   | if readable in a fight (game check), else 4.11 |
| Target is casting (interruptible)       | ?            | 4.11+ | if readable                                    |

- **What the row's columns do needs no condition:** the Talent column (the main tree, `isTalentTreeOn`, the same test
  as "My talent tree") and the When column (in or out of combat, an enemy, ally or any target). A row is a filter of
  its own, so "Fire Blast (Fire)" with Talent Fire is the way to tie logic to a tree. Both columns are in the Advanced
  view only (`style-row-layout.ts`): Help says so. "My talent tree" leaves the condition list; a converted rule of it
  moves to its row's Talent column where it is the row's only Glow rule (or a No glow rule over all of them), else stays
  as a condition read as before, shown and kept but not offered, and its spell is marked "Check this spell".
- **Readable:** yes, no, or **unknown** (a buff the game hides with no Cooldown Manager icon to read it from).
- **An unknown is never "yes" and never "no"**; NOT in front of it stays unknown. A rule set with an unknown doesn't
  hold. So an unknown never lights a glow: a missing glow is better than a wrong one. (Today an unknown No glow rule is
  skipped, so the spell may glow: that changes; see the conversion.)
- **Game-decided in a fight** (stacks, health, mana, the target's health): the addon hands the game a gate (a mask on
  the glow) and the game shows the glow only where the value fits. Always shown with the numbers: "below 3 (0–2
  stacks)", "below 35%", "3 or more". The same words in the window, the editor and the tooltip.
  - **NOT works on them too:** it flips the compare (not "below 3" = "3 or more"), the other side of the same gate.
  - Each rule set draws its own glow, gated by its game-decided condition.
  - **Up to 3 in a rule set.** Each puts a mask of its own on the glow, and a texture takes 3 at most (checked in the
    game: 1, 2 and 3 masks fed the hidden health percent show in their ranges in combat, NOT too; a 4th fails). A 4th
    is an error in the Note column and the editor ("more than 3 in-combat conditions: can't work in combat"), and that
    rule set lights nothing in a fight.
  - Percents become gates too (a StatusBar fed the game's hidden percent), so the glow's alpha stays free. A mask works
    on textures only: the faded message of a percent rule keeps its curve (`ValueCurvesService`); only the glow is gated.
    The message shows only where the percent is the rule set's only gate: with another, it would show where the glow
    doesn't (branch review, 2026-12-06).
  - Such a glow can only fade in and out: no sound, repeat or glow time (nobody knows when it starts). The row's
    settings grey those out with the reason while it has such a condition.
  - A range ("2–3 stacks") is two such conditions in one set ("Heating Up at least 2 AND Heating Up below 4").

### The look

- **A rule set takes the look of its row.** A different look for some logic = another row of the spell, under a name.
- Two rows that hold at once draw two glows on the button (GlowService keeps one overlay a button and key), each with
  its own sound and message; the tooltip names both rows.
- **The name** is typed in the add row, beside the spell ID (optional), and can be changed in the rules window. It is
  shown in brackets after the spell's name, as the rows of today's groups are ("Revenge (dodge)", "Templar's Bulwark
  (low health)"). A name once a spell. Built-in rows keep the names of today's built-in groups ("Shadow Bolt (CDM)", "Shadow Bolt (backup)").

## The beta switch

- **"Use advanced proc rules (beta)"** (`shouldUseProcRules`) stays on the Procs tab, and keeps its value:
  - **Off** (the default): today's Procs tab and the old engine (the cues), untouched. Nothing of the rework shows.
  - **On:** the rows of this plan, with the Rules column. The Proc rules tab goes.
- **A player who had the beta on is on the rows after the update**, and an imported string with it on lands there too.
- **Two engines, not three:** today's rules engine (the 4.1 beta) is not kept beside them; its rules become rows.
- **The rows are made once from the old keys** (by the engine, `proc-rows-saved.ts`, while `procRows` isn't converted,
  whatever the switch says) and the old keys stay as they are. The switch only picks which engine reads: off brings the old engine
  back exactly as it was, on again the rows as the player left them. The built-in rows share the Procs rows' switches
  and looks (their row keys), so a change made with the switch off reaches them too.
- When the rows are ready, the switch goes on by default (a release of its own), and later goes with the old engine.

## Built-in rows

- Each has a **stable ID** ("WARLOCK.shadowBoltCdm"), instead of today's `spell:kind:value` key; the old keys are
  moved once.
- **Its rule sets are like the player's:** switched off, edited, deleted, added to. No locked rows, no Copy.
- **A Defaults button** in the rules window puts the row's rule sets back to the addon's. A built-in row the player
  changed keeps its own list (saved under its key); Defaults drops that list, so the row follows the addon's again.
  Shown only while the row differs from its defaults.
- **The new built-in rows** of 4.10: Mage: Evocation at low mana (about 30%), the mana gem at low mana (once items
  work), Fire Blast "Glowing when In range AND not Heating Up 3 or more" (#103; Fire Blast has no glow today).
  Everyone: Healthstone at low health (its item IDs must be added to wow-data and checked on Wowhead Forever first).
- **On for a new player, offered to one who has a config** (once on the rows; a new player starts with the beta switch
  off while it is a beta):
  - **No saved settings yet** (a new install, or a character on a fresh profile): everything is on by default, the new
    rows too.
  - **Saved settings** (from any older build, saved or imported): the player's config decides. Everything of the old
    systems is migrated (see Converting); the new rows start off, so nothing glows that didn't, and a **Suggested for
    <class>** card on the Procs tab offers them, one click each, closable for good.

## Items (#110)

A row may light an item, on its buttons as Low stock finds them (`getItemButtonKey`, `GlowService.show`). Its
conditions: my health, my mana, buff up, role, stance (none that needs a spell); the tree is its row's Talent column.
The proc and hidden-glow paths take spells only today, so items need their own path (M).

## The Procs tab

The Procs tab stays as it is: table rows with the same columns, Basic and Advanced views. **The Proc rules tab goes.**
The logic opens from a gear in the row:

```
Spell                          Type   Look      Message  Sound   Rules   Enabled
---------------------------------------------------------------------------------
[ic] Fire Blast                Proc   (normal)  [x]      -       [gear]    [x]
[ic] Fire Blast (Heating Up)   Proc   (orange)  [x]      Ding    [gear]    [x]
[ic] Pyroblast                 Proc   (normal)  [x]      -       [gear]    [x]
[ic] Pyroblast (Hot Streak)    Proc   (purple)  [x]      Ding    [gear]    [x]
[ic] Mana Ruby                 Proc   (blue)    [x]      -       [gear]    [x]
---------------------------------------------------------------------------------
Add:  Type [Proc v]  Spell or item ID [     ]  Name [Heating Up  ]  [Add]
                                     Suggested for Mage: [Evocation +] [Dismiss]
```

- **The Rules column** is the Below column, which keeps its place on every tab and is empty on the Procs tab today
  (`style-table.service.ts`: it says Below with a limit, Before where a buff runs out, else nothing). On the Procs tab
  its header says **Rules**. It is in the Basic view too (`BASIC_COLUMN.belowLimits`), so everybody sees the gear.
- **The gear** works like the message's: dim until the row's rule sets were changed. Its tooltip lists them ("Glowing
  when: Hot Streak is up"); a click opens the row's rules window.
- **The add row** gets a **Name** box beside the spell ID. The ID box also takes a typed name, a shift-click link
  (`ChatFrameUtil.InsertLink` hooked) or a drop from the spellbook or the bags (not from the bars: the bar loses its
  spell; item names only for items the game has seen). Adding opens the new row's rules window on the starting
  points. An item with a rule (Mana Ruby) gets its row here, not on Consumables.
- A row's Enabled switches that row alone.
- While the beta switch is off, the Procs tab is today's, without the Rules column, and the old engine lights it.

## The rules window

One row at a time, itself a small table:

```
+- Fire Blast (Heating Up) ----------------------------------------------------------+
| Name [Heating Up     ]                                                             |
| Glowing when:                          Enabled  Log   Note                         |
|   In range AND not Heating Up 3 or more  [x]    [ ]   (combat) in combat: fade only |
|   Hot Streak is up                       [x]    [x]   (!) not in the Cooldown       |
|                                                        Manager [Turn on]           |
| [+ Add a rule set v]                                   [Defaults]      [Close]     |
+------------------------------------------------------------------------------------+
```

- **Enabled** switches a rule set (the word is Enabled everywhere, as in the table).
- **Log** (see below) writes to the chat what the game hid in a fight for this rule set.
- **Note** says what to know, with the table's own warning icon: "not in the Cooldown Manager" (with a button that
  turns it on; tracking a buff needs a reload, and the button says so), "in combat: fade only", "more than 3
  in-combat conditions: can't work in combat".
- A click on a rule set opens the editor; each has a bin, far from Enabled, and a deletion can be undone.
- **Defaults** on a built-in row that was changed (see Built-in rows).
- A row of the player's is deleted by the X of its Actions column on the Procs tab, as an added spell is, once asked
  (decided 2026-12-06: no Delete row button in the window). The Note takes Turn on's place where it has none, and two
  lines.
- A spell or an item dragged onto an ID box, or shift-clicked into it while it has the focus, goes in as the ID it wants
  (decided 2026-12-06): the table's add row on every tab (an item's ID for the low stock, its Use spell for a weapon
  buff, its link for a proc row), and the editor's "Other (ID)..." box (a spell's ID).
- The add row has no type button on a tab of one type (Procs, Debuffs); with the rules on, the Name box takes its place
  before Add, and the header and tip say it takes a spell or item by its ID, name or link (decided 2026-12-06; the word
  stays Name: it names the row, not one rule set).
- What goes in shows at once (decided 2026-12-06): beside Add, the icon and name of what the add row would add, read as
  Add reads it (an item by its ID until the game loads it; grey when there is none); an ID box that would take what is
  held on the cursor lights gold, as the action bars do; the editor's value button shows a spell's icon before its name.
- A dropped or shift-clicked item goes into a proc row's add row as its ID, "8008", and the row remembers it is the
  item's (even where a spell has that ID) until the box is typed in; the preview says which, "Mana Ruby (item)" or
  "Holy Strike (spell)", only there, where both can be added (decided 2026-12-06: the game draws no link in a box, it
  looked empty; "item:8008" was turned down). The editor's "Other (ID)..." box shows its spell beside it; a row's Spell ID
  box (Advanced view) takes a drop at once, and a tip over it names the spell typed (no room beside it).
- There is no live "now" view: the options close in a fight, where it would matter. The Log does that job.

## The editor

"Add a rule set" (and a new row's empty window) lists starting points: When a buff is on me / When a buff has N stacks
/ When my health or mana is low / When the target's health is low / When it's usable, instant or free / Custom. A
starting point fills a new editor; there is no "Start from" inside it.

```
+- Fire Blast (Heating Up): a rule set -----------------------------+
| All of these:                                                     |
|  [    v] [In range         v]                                [x]  |
|  [not v] [Buff stacks v] [Heating Up v] [at least v] [3]     [x]  |
|          not 3 or more: 0-2 stacks. In combat: fade only.         |
|  [+ And]                                                          |
|                                [Delete]   [Cancel]   [Save]       |
+-------------------------------------------------------------------+
```

- The first box of a condition is empty or **not**. Picking "not" writes the meaning out under it, with the numbers.
- **Buffs:** a dropdown: the class's known procs, the Cooldown Manager's tracked buffs, "Other (ID)…".
- **Greyed choices** say why in the label.
- **A fourth in-combat condition** shows the error under it in the editor too: "more than 3 in-combat conditions: can't
  work in combat".

## Explaining the glow

- **The button's tooltip** names the row and quotes the rule set, as the rules window words it: "Glowing because: Fire
  Blast (Heating Up): In range AND not Heating Up 3 or more" (built-in: "… (built-in)"); for a game-decided rule set
  "May glow in combat: Mana Ruby: My mana below 35%". `TooltipService.addSpellLines` / `addItemLines` exist; whether
  the tooltip can read its spell in a fight is to be checked.
- **The Log:** for a rule set with Log on, in a fight, when its answer hangs on something the addon can't read, one
  line in the chat, once a fight and again only when it changes: "Glowing Bars: Fire Blast (Heating Up): Heating Up is
  decided by the game in combat" or "…: Hot Streak unknown in combat (not in the Cooldown Manager)". Off by default.

## The engine

- **One pure evaluator:** a row → for each rule set its readable answer (yes / no / unknown) and its gates (a side of
  each, for NOT). It feeds the glows, the tooltip and the Log, and it is the fuzz test's subject.
- **One service for the game-decided rules** draws one glow a rule set, with a mask for each of its gates. It replaces `HealthRulesService`,
  `StackRulesService`, `LowHealthDefenseService` and `DefensiveExecuteService`; Templar's Bulwark and Execute in
  Defensive Stance become built-in rows (Execute needs the stance condition).
- Reused: the checks map, `readStacks`/`isBuffUp`, `glow-gate.utils` (it has "below"), `ValueCurvesService`,
  `findGlowTargets`, the Cooldown Manager status, the style window, `ButtonGlow`. GlowService already keeps one overlay a
  button and key, so several glows a button work.
- Lint: wire it in `addon-proc-rules.ts` (`addon.ts` is full); split the evaluator out of `proc-rules.service.ts`; keep
  the per-kind checks in a table (complexity 12); the style files and `settings.interface.ts` are near 300 lines.
- **A string used in more than one place is one named `const`** (settings keys, key prefixes, built-in row IDs, frame
  names, texts, chat lines), and the tests read the same const. New code only; a union literal the compiler checks may
  stay as it is.

## Converting today's rules

- Saved under a new key (`procRows`). The old `procRules` stays as it is: older builds keep reading it, and
  **Restore my old rules** (through 4.10 and 4.11) converts it again. The key goes when the old engine does.
- **Both engines go into the rows.** The old engine's procs (`PROC_CUES`, `SPELL_PROC_CUES`, `TARGET_TYPE_CUES`,
  `LOW_HEALTH_CUES`) and the built-in proc rules become built-in rows; a built-in row keeps the key of the Procs row it
  replaces, so its switch (`enabledSpells`) and its look (`styles`) stay. The old engine's tests run on the rows: the
  glows a player of the old engine sees must not change.
- **A group becomes a row of the same name**, with the same look and switch (its row key stays, so nothing a player sees
  changes colour); the rules of no group go to the spell's row of no name. Each Glow rule becomes a rule set of one
  condition.
- **A No glow rule becomes "AND not …"** in the rule sets it blocked: today a Glow rule wins over a No glow rule of the
  same number, so it goes into the spell's rule sets from Glow rules of a **larger** number, whichever row. Where that
  set has a game-decided condition already and the No glow one is game-decided too, the set gets both (up to 3)
  and the spell is marked "Check this spell".
- **Built-in backups stay rows of their own** (Shadow Bolt (backup), Lightning Bolt (Clearcasting backup)), with their
  switches and looks (decided 2026-12-05); with two glows a button they may glow beside the row they back up.
- **Saved once** (step 3, part B): when the spellbook is first indexed after a login (the spells' names, which tell a
  spell's ranks, are known then), or when settings without rows come in later; until then the engine makes them from the
  old keys each time. `repairSettings` can't do it: it has no spell names.
- **Whose a rule set is** isn't saved: in a built-in row, a buff the row doesn't ask for by default is the player's, and
  may be told by the addon's memory (as an own row's buffs are).
- Converted as off: own rules saved while the beta switch was off. A group row switched off stays a row switched off.
- **Four answers change on purpose**, and the fuzz test against the old engine expects exactly these:
  1. an unknown No glow condition now keeps the spell dark;
  2. the health and stack rules now obey a readable No glow (today they ignore it: a bug);
  3. a saved No glow rule on stacks, health or mana (the tab never offered it, but a saved one passes the repair and
     lights the spell today) is converted as off;
  4. two of the player's own groups of one spell that hold at once now both glow (today the lower number lit alone).
  The conversion lists the spells where these can happen (a No glow rule on a buff or creature type the game can hide,
  or on a game-decided kind; own rules in more than one group of a spell) and marks them "Check this spell".
- **A one-time note**, only for players on the rows who had own rules or switched built-ins off: "Your rules were converted: the
  same glows, except the spells marked Check this spell. Priorities are gone from the rules; your rows and colours stay."
  Never "gone". A link lists the marked spells.
- Release notes: edits made in 4.10 don't reach older builds.

### Shared strings (profile import and export)

- **The conversion runs once for any settings without rows** (see Saved once above): the saved ones, an imported string
  and a stored profile a character copies, each taken in at the next load. So **a GB1 string made by any older build**
  (the old engine, or rules with groups and priorities) imports as rows, the same way the saved settings convert. The
  built-in rows of every class are converted at once, as a profile may serve characters of several classes.
- **The added spells** travel beside the settings (the string's `addedSpells`, a character's own list), and "proc" is
  an addable type (`ADDABLE_TYPES`): a proc the player added by ID on today's Procs tab. Each becomes an own row of no
  name, with one rule set that does what an added proc does today (to read in the code first; most likely "Usable"),
  its look and switch kept. One added after the conversion has no row and glows while usable, as before; the X of
  an added proc takes out the added spell and that row together (branch review, 2026-12-06). The same conversion runs
  where an import adds spells (`ProfileShare.addSpells`, and the
  spells an imported profile leaves for the character that copies it, `importedAddedSpells`).
- **An imported old string counts as a config**: the new built-in rows come in off and are offered on the Suggested
  card, as for a player who updates.
- An export carries the new key, and the old `procRules` and added spells as they are. The format number stays 1: an
  older build skips the key it doesn't know and keeps reading `procRules`, as the older-builds courtesy has it.
- Tests, each from what an older build exported (4.8.2 and 4.9.0-beta.1, made by their own code in the test kit, with the
  switches and looks set in the table): `test/specs/old-export-{warrior,warlock,mage,mage-mana}.saved.ts`, made into a
  string with `makeString`. The test kit's encoding keeps the table, so the GB1 encoding itself stays tested as today:
  - the old engine with proc rows switched off and restyled; rules with groups, priorities and No glow rules; added
    procs: each imports to the expected rows, switches, looks and glows;
  - imported as this character's profile, and as a profile of its own then copied by another character;
  - export then import in the new build gives the same rows;
  - the new rows stay off after an import of an old string.

## Words

- "Rule set" for a set of conditions, "Glowing when", "not" in front of a condition, "AND" between conditions. "Name"
  for a row's name. "Enabled" for every switch. "Defaults". "Log". "In combat: fade only".
- Never in the UI: priority, group, backup, Keep dark, No glow, else, unknown, gate, mask, curve, secret, "the game
  checks it".

## In the game first (by hand, before the in-combat part)

1. Stance: `/run local f=GetShapeshiftForm() print(issecretvalue(f), f)` in combat (warrior or druid).
2. Combo points at 3:
   `/run local p=UnitPower("player",Enum.PowerType.ComboPoints) print(issecretvalue(p), C_Secrets.ShouldUnitPowerBeSecret("player",Enum.PowerType.ComboPoints))`
3. Cooldown: `/run print(issecretvalue(C_Spell.GetSpellCooldown(ID).startTime))` in combat.
4. A dev build: two and three gates on one glow (stacks 2–3; stacks and a percent), which sets how many a rule set
   may have before the warning becomes an error; a percent gate fed from `UnitHealthPercent("player")`; the other side
   of a gate (NOT); the button tooltip's spell in combat.
5. Drag a spell off a bar onto an addon box: does the bar keep it? Shift-click a spell into an addon edit box.

**Results (2026-12-05, a warrior, with a probe addon):**

- Stance: readable in combat (`GetShapeshiftForm` gave 1). The stance condition can be readable.
- Combo points: readable in combat (0, `ShouldUnitPowerBeSecret` false); 3 points not seen (a warrior has one).
- Cooldown: `C_Spell.GetSpellCooldown` start and duration are secret in combat. "Spell is ready" goes by the cooldown
  tracker only.
- The health percent is secret even out of combat (`UnitHealthPercent`, with or without a curve). A StatusBar takes it.
- **Masks: a texture takes 3 at most**; the 4th fails: "Texture already has the maximum number of mask textures (3)".
  The glow's art (`ActionButtonSpellAlertTemplate`) has no masks of its own, so a glow has all 3. A rule set with more
  than 3 in-combat conditions is an error.
- Shift-click into an addon box works by hooking `ChatFrameUtil.InsertLink`; the link has the rank ("Thunder Clap
  (Rank 2)").
- A drop from the spellbook works: `GetCursorInfo` gives "spell", its book slot, "spell", its ID.
- **Gates of 1, 2 and 3 masks on one texture, fed the hidden health percent, show in their ranges in combat too**, and
  so does the other side of a gate (NOT). Several in-combat conditions in a rule set work: up to 3, no warning needed.
- A spell's tooltip in combat gives its ID readably (`TooltipDataProcessor`, type Spell); a macro's is type 25.
- A drag from an action bar takes the spell off the bar: the add box takes drops from the spellbook and the bags only.

## Steps

**The whole rework is built first, the lead tests it in the game, and only then does a beta go out.** No release in
between: a public beta has either the old proc rules whole or the new ones whole.

- On a branch of its own, `feat/proc-rules-rework`, made from `development`. Fixes to the 4.9.0 beta go on
  `development` and are merged into the branch.
- The parts below are the order of the work and of the reviews (each reviewed before the next), not releases. The lead
  tests on the branch (built and copied into the game) whenever a part can be seen.
- When the lead's test of the whole passes: the branch goes into `development`, 4.9.0 is released, then
  4.10.0-beta.1.

0. **The game checks** (done 2026-12-05 with a probe addon; see the results under In the game first).
1. **The engine (L):** the data (rows, names, rule sets, NOT), the evaluator, stable IDs, the conversion of both
   engines with the fuzz test, the shared strings with the fixtures, Restore, the beta switch picking the engine.
   Done 2026-12-05 but for what needs the UI (moved to step 3): saving the conversion once, Restore, the import tests
   from the old exports.
2. **In combat (L):** one service for the game-decided rules, percents as gates, NOT on them, Bulwark and Execute as
   built-in rows, the stance condition. Done 2026-12-05; a hidden rule set glows beside another lit row. Moved to after
   step 3 (decided by the lead): two readable rows of one spell lit at once drawing two glows (the tick's glow, sound and
   message go by spell today), and the tests of NOT on an in-combat condition, 2–3 of them in a rule set and a 4th refused
   (only saved rows can hold them).
3. **The UI (L):** the Rules column and its gear, the rules window (Enabled, Log, Note, Defaults) and the editor (the
   Proc rules tab goes), the Log, the tooltip line, greyed choices (`MenuChoice` gets `isDisabled` and a reason), names
   and links, the buff dropdown, Suggested for <class>, the note. In this order, each reviewed before the next:
   - **A.** The Procs tab lists the rows (built-in and own) while the switch is on; the Rules header and the gear with
     its tooltip (read only).
   - **B.** The rows saved once (every class's built-in rows at once, as profiles are shared) and the engine reading
     them; the Proc rules tab goes (its switch moves over the Procs tab); Restore my old rules (beside the switch, with a
     yes/no question, while old rules exist); the import tests from the old exports; the tests of NOT, 2–3 and a 4th
     in-combat condition. Done 2026-12-05. Until part D, no rule set can be added.
   - **C.** The rules window: Name (a rename moves the row's look and switch), Enabled, Log, Note, the bin with undo,
     Defaults. Built-in rows have no Delete (Enabled and Defaults instead); own rows get IDs `own.<n>`. Done 2026-12-05:
     only own rows have the Name box (a built-in row's `changed` entry holds rule sets only); a row whose rule sets are
     all off stays on the Procs tab, dark, to switch back on; the CDM note says where the buff stands, its Turn on
     button waits for part D.
   - **D.** The editor, a popup over the rules window, opened from the starting points; `MenuChoice.isDisabled`. Done
     2026-12-05: a condition the game decides takes a compare box in place of NOT (NOT is that compare turned round:
     "below 3 stacks (0–2)", "35% or more"), and the words everywhere say it so; the buff list holds the buffs the class's
     and the player's rows ask for and the Cooldown Manager's buff groups; Turn on (the CDM note) sets the access to Full.
   - **E.** The add row (Name, a typed name, a link, a drop from the spellbook; a new proc is saved in `procRows`
     only), the tooltip line and the Log. Done 2026-12-05: an empty row's window lists the starting points as buttons;
     the name, link and drop work only while the switch is on (off, the add row is as it was); items wait for step 4.
     The shift-click hook and the drop can't be run in the test kit: to check in the game.
   - **F.** Check this spell marks, the one-time note, the Suggested card with Evocation and Fire Blast. Done
     2026-12-06. Fire Blast is "Fire Blast (Heating Up)": in range AND below 3 stacks of Heating Up 48107 (the ID the
     player's rule had; Wowhead Forever has no page for it: to check in the game). Named, so its switch is not that of an
     old Fire Blast rule of the player's.
     "New player" = a fresh start: nothing saved, on a new profile of its own; a new character on a copied profile, and
     a config taken in later the same session (a profile, an import), count as a config. A class's new rows are looked
     at by the first character of that class. The Evocation row is named "low mana": a row of no name would share its
     switch with the Evocation cooldown. The marks come only from spells with rules of the player's.
   - Then the part moved from step 2: two readable rows of a spell lit at once. Done 2026-12-06: with the rules on, a
     tick's procs are look rows (a spell's, a group's, a built-in one's own), each with its glow, sound, message, glow time
     and repeat; the tests of NOT and 2–4 in-combat conditions were there already (proc-rows-gates.spec.ts).
4. **Items (M):** #110 with the mana gem suggestion; spell ready; combo points if readable. If it holds up the test of
   the rest, it goes to a later beta whole. In parts, each reviewed before the next (decided 2026-12-06):
   - **A. The engine.** An item row is a row whose `spellId` is the item's button key (`getItemButtonKey`, as Low
     stock's rows are) with its `itemId` beside it (the repair makes the key from the ID): its glows, looks, switches
     and sounds then go as a spell row's. It may glow while the item is in the bags and on a bar, off its cooldown.
     Its conditions: my health, my mana, buff up (and stacks), role, stance; a rule set asking anything of a spell
     lights nothing on an item. Both paths: the tick's (readable) and the game's in a fight (health, mana). Done 2026-12-06: the item's cooldown is read by its key
     (`CooldownsService.readCooldown`); an item none of which is left glows nowhere, on either path.
   - **B. The UI.** The add row takes an item (ID, link, a drop from the bags); the item's row on the Procs tab (its
     name and icon); the editor greys what needs a spell ("needs a spell"); the tooltip line. Done 2026-12-06: a number
     is a spell's ID where a spell has it, else an item's; a name is a spell's first, else an item's the game has seen
     (`findItemByName`); an item dropped from the bags puts its link in (its ID could be a spell's). The window's starting
     points and the editor's types grey with "needs a spell"; the item's tooltip has the glow line (by its key).
   - **C. The built-in item rows**, offered like the new spell rows: Mage: the mana gem at low mana (one row a gem:
     Agate, Jade, Citrine, Ruby); everyone: Healthstone at low health (its IDs checked on Wowhead Forever first).
     Done 2026-12-06: the gems at 40% mana (before Evocation's 30%), named "low mana"; a row for each of the 15
     Healthstones (5 ranks, each with Improved Healthstone's two) at 35% health, named "low health", in a list of every
     class (`listClassRows`). Named, so their switches are their own, not the item's Low stock one or a row of the
     player's on it. A named item row's switch is keyed by the item's ID ("group:item:8008:low mana"), as the game knows
     an item's name only once it has seen it. A built-in item row shows on the Procs tab and the Suggested card only
     while its item is in the bags; Dismiss leaves those not shown off too. The card's offers wrap to more lines.
   - **D.** Spell ready and combo points, if readable; else to a later beta. Done 2026-12-06, both readable in a fight:
     "Spell off cooldown: <spell>" asks another spell's cooldown, by the cooldown tracker (the row's own spell glows only
     while ready anyway, so asking it would do nothing), the spell picked from the spellbook's spells with a cooldown or
     typed by its ID; "Combo points: N or more" (NOT: below N) takes a compare and a number like stacks, 1 to 5, first 5,
     but is not one of the 3 the game decides. An item's row may ask both.
5. Texts (short), Help, README, release notes; the issues answered. Done 2026-12-06 but the issues: the old tab's 29
   unused texts gone; "priorities" out of the conversion note and "unknown" out of the Log (the Words); Help's Proc
   rules section rewritten for the rows (Glowing when, the window, adding a row, what a fight hides, Talent and When,
   items); README has a Proc rules bullet; release-notes/4.10.0.md written (the version bump stays for the release).
   The issues (#103, #104, #110) are answered by the lead at the release, from the drafts in the step 5 report.
6. The review of the whole branch (2026-12-06), its 7 findings fixed: a spell whose rows are all named (one only the
   game lights in a fight too) no longer takes its plain switch, the cooldown's or the item's Low stock one (Evocation,
   the gems and Healthstones were dark with it off); a converted spell keeps its glows, as its rows come in off where
   that switch was off and none was read out of a fight. The editor's + And on an item's row starts with My health, and
   a rule set asking a spell on it won't save ("An item's row can't ask this."). Save takes a number still being typed.
   The percent gates open and shut at whole percents (the curve in steps: 35.5% is 35), the NOT message full from the
   next whole one. The editor closes when a rule set is deleted, put back, or the row reset or deleted; a name being
   typed goes to its row when another one's window opens. "Glowing because" only while the glow is up (not on the
   spell's cooldown). The settings migration tests leave the offered item rows' switches out.

**Later (4.11+):** "Pick the best of 2–4" (only readable glows hold others back; members opt in; never items,
defensives or missing buffs; a short hold before switching), target casting (if readable), sharing one row as a
string, the beta switch on by default, and then removing it with the old engine (each its own release; the old
engine's tests run on the rows first).

**Dropped:** "Is glowing" as a condition (two spells asking about each other flicker), a "Not glowing when" list (an
exception is a "not" in its rule set), a live "now" view (the options close in a fight; the Log instead), Copy of
built-ins (Defaults instead), "exactly N stacks", counting enemies, buff time left.

## Tests

The test-kit already has secret numbers, StatusBar masks, curves, Cooldown Manager windows with secret state,
`C_Secrets`, stances and seeded random. It needs: `GetCursorInfo`/`ClearCursor` and a drop, `ChatFrameUtil.InsertLink`
with `hooksecurefunc`, `GetShapeshiftForm`, secret combo points, `UnitHealthPercent` without a curve returning a secret,
and a cap on masks a texture.

## Decided by the lead (2026-12-04)

1. **Rows:** one row = a spell + an optional name; the same spell may be added again under a name, with other logic and
   its own settings. The rows stand alone: no order, no logic between them; two may glow at once. (One look a spell and
   a look per rule were turned down.) The name in brackets, as today's group rows; a dash ("Fire Blast - Heating Up") is
   the other way, if brackets clash with something.
2. **Logic:** one list, Glowing when: rule sets OR'd, conditions AND'ed, NOT in front of any condition.
3. **Built-ins:** editable like the player's own, with a Defaults button.
4. **The rules window** is a small table: Enabled, Log, Note. No live view; a Log to the chat instead, switched for
   each rule set (not once a row).
5. **Several in-combat conditions in a rule set** are allowed: up to 3, the game's limit (checked in the game); a 4th
   is an error in the Note column and the editor.

6. **Defaults:** a new player gets everything on; a player with a config keeps it, migrated, and the new rows are
   offered on the Suggested card.

## Decided by the lead (2026-12-05)

1. **One tab with a switch:** the beta switch stays on the Procs tab and picks the old engine or the rows; whoever had
   the beta on stays on it, now on the rows. Today's rules engine is not kept as a third.
2. **A branch of its own** for the rework, made now. 4.9.0 stays a beta until 4.10.0-beta.1 is ready to go out, and
   is released just before it.
3. **Built whole, tested by the lead first:** no beta of a half; 4.10.0-beta.1 is the whole rework, after the lead's
   test in the game.

## Decided by the lead (2026-12-06)

1. **Debuffs out of beta, in 4.10.0:** the Debuffs tab's beta switch goes. Whoever had it on keeps the Missing debuff
   type's Enabled (its Defaults row) as it was; whoever had it off gets it off, once (a saved mark), and so does a new
   player: debuff reminders are off by default for now, turned on by that Enabled. The tab can be changed like any other.
   An imported profile string goes through the same conversion: the import now hands the repair an older build's keys
   too (as a load does), and drops what is left of them after it. The old switch's value stays saved (no longer read),
   like the old `procRules`, so an older build (4.8.2, 4.9) still finds the debuffs on where they were.

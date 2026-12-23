# Handover: Glowing Bars work (state on 2026-12-23)

For the next Claude session in `c:\workspace\forever-reminders`. Read this first, then the auto-memory (MEMORY.md is loaded on its own) and the user's CLAUDE.md. This file lives on `development` only: remove it before `development` is pushed to `main` (a release does that).

## 1. Where things stand

- `origin/main` is at `fdcabdc chore(glowing-bars): release 4.12.2`; `development` is that plus this file.
- **Released:** Glowing Bars **4.12.1** (2026-12-16) and **4.12.2** (2026-12-19). Both are on GitHub, CurseForge and Wago. The game has 4.12.2 deployed.
- **Issue #124** (weapon buff ignores the Talent column): fixed in 4.12.2 (`bbcbfef`), closed, reply posted.
- **Issue #125** (utility cooldowns glow as a fight ends): OPEN, waiting on a test by the user (section 3).
- No uncommitted work. No running background jobs.

## 2. What the last releases changed

**4.12.1** (commits `078ab32`, `4dd2bf3`, `22ff924`, `1be93d7`, plus `a76444f` API types to build 71427):
- The Enabled box shown in the table now always switches the glow: a built-in spell also added by ID (any rank), a class buff with a fixed ID, a proc whose switch sat on another rank.
- A spell added on two tabs keeps a row on each (added spells go by ID **and** type).
- A typed ID moves a converted proc row with its rule sets.
- Proc rules (beta): an ID typed in the player's own proc row moves only that row (look and switch along), not a global ID fix.
- Key code: `ProcRulesService.isOwnRowOff` (cached `ownSwitchKeys`), `AddedSpellsService.listAddedBeside`, `WeaponChoiceService.isSwitchedOn`, `proc-rows-edits.ts` (`changeRowSpell`, `changeLookRow`).

**4.12.2** (`bbcbfef`):
- A class keeps one weapon buff per weapon (`WeaponChoiceService.findSelectedWeaponBuff`). The pick ignored the row's Talent, so the glow filter hid it and the next buff was never tried. Now `createPickedWeaponBuff` skips a buff whose row's Talent does not hold (`isTalentTreeOn` with `styles.getStyle("weaponBuff", spellId).talentTree`), as it skips a switched-off one. `weaponChoice.useLooks(styles)` is wired in `addon.ts` (the `useLooks` loop).
- Tests: `test/specs/warlock.spec.ts`, "a warlock's two stones, each with its own Talent (issue #124)". 3 of 4 fail without the fix.
- By design: with both stones on "Any" only one glows (the one put on last).

**Known old quirks left alone (told to the user):**
- An added spell switched off turns back on when its ID is changed.
- An added proc with no rule row, beside a named row of the player's on the same spell, shows as on but never glows (only if added while the advanced proc rules were off).

## 3. Issue #125: where the investigation is

Reporter Tempo0o0o: Warlock 55 Affliction, undead, enUS, build 71542, Glowing Bars 4.12.1.
- The Hearthstone (item 6948, spell 8690) glows when combat ends; with it switched off, Cannibalize does.
- Their answers: When is "Always"; Cooldown Manager not shown (Cannibalize is in its list); no other bar or cooldown addon (only Spell Activation Overlay); persists with all other addons off.
- **"Also after wanding the Hearthstone key glows as well."** "Only started when I posted the original bug."
- My comment asking questions: https://github.com/vattiss/wowkit/issues/125#issuecomment-7855718046

**User's test on the Warrior:** no glow at the end of a fight. The spell-cooldown macro printed `false 0` out of combat and `true secret` in combat, so C_Spell.GetSpellCooldown is secret in combat (the addon handles this).

**Current theory: the wand.**
- Shoot may put a short lockout on items, slightly over 1.5 s.
- `CooldownsService.buildRead` (packages/@wowkit/wow/src/cooldowns.service.ts) and `CooldownTrackerService` count only up to `GLOBAL_COOLDOWN = 1.51` as the global cooldown. A longer read is a real cooldown, so `GlowCuesService.checkRunning` marks the spell seen running and drops it from the ready list. When the lockout ends, the `GlowSchedule` key is forgotten and starts over: the cooldown "came back" and glows for its glow time (3 s).
- The Warrior has no wand, which fits the failed repro.

**Pending:** the user tests on the Priest (17) with a wand.
1. Hearthstone on a bar, `/reload`, shoot a mob with the wand.
2. While wanding, press:
   ```
   /run local s,d=C_Container.GetItemCooldown(6948) local f=issecretvalue print("GB125",InCombatLockdown(),f and f(d) and "secret" or tostring(d))
   ```
3. Note whether the Hearthstone glows during or after the fight.

**How to read the answer:**
- A duration a bit over 1.5: confirmed. Fix idea: don't count a lockout as the cooldown running, for example by ignoring reads no longer than the wand's or the GCD's length, or by requiring a read longer than a few seconds for a utility cooldown. Check against the existing specs (`cultivation.spec.ts`, `utility-cooldowns.spec.ts`, `shadowmeld.spec.ts`, the ready-cooldown specs).
- "secret" in combat for items too: the item path also goes hidden, and then only `readCooldownIcon` and `endsAt` decide.
- No glow and plain numbers: ask the reporter for more.

**Other leads:**
- Cannibalize also glowed, and it is a spell (secret in combat). Its row may go the same way via the global cooldown or the Cooldown Manager icon (`readCooldownIcon`). The Cooldown Manager is "not shown" for them, so `isRunning` should skip it.
- No cooldown logic changed between 4.12.0 and 4.12.1; only `22ff924` touched `glow-cues.service.ts` (the switch check). "Only started then" is probably coincidence.
- The test kit can't fake hidden item cooldowns: `C_Container.GetItemCooldown` in `packages/@wowkit/test-kit/src/world/install-items.ts` never hides; `areCooldownsHidden` covers spells only. A test of the wand case needs `itemCooldowns[6948] = { start, duration: ~1.6–2 }` set and cleared.

## 4. Open items and offers (not approved yet)

- Issue #125 above.
- **Offered, not approved:**
  - carrying an added spell's switch to its new ID;
  - Dedicated Study on the built-in Utility list with "Until done";
  - a tracking issue for the 12.2 stack change.
- **#127 (bug, leftbones, Mage 35 Fire, 4.12.2):** Pyroblast (12505) glows at 3 stacks of Heating Up, but its message never shows. Not investigated yet. Lead: the game hides stacks in a fight, so the game itself decides that glow; see the header and the message code of `src/glows/hidden-rules.service.ts`, which limits when such a row can show a message.
- **#126 (enhancement, leftbones):** a setting to show spell and item IDs in tooltips while the Glowing Bars window is open. Not planned yet.
- **PR #123** by greenkms (`feat/cooldown-lead`, +60 -14, 9 files): extends Before to ready and utility cooldowns. Open, not reviewed; its CI run shows `action_required`, waiting for the user's approval.
- Other open issues (enhancements): #122 Well-Rested, #121 don't glow when another player applied the same buff, #116 mana percentage glow, #115 attack glow, #107 Healium, #105 controller UI Blessings, #101 icons while on cooldown, #87 desaturate when unusable, #85 queued Heroic Strike.
- The memory `actions-update-pending` (workflows on Node.js 20 actions) still stands; the release run warns about it.

## 5. How the user works (rules to follow)

**Language and text**
- The user writes Hungarian. Everything you write is English: replies, code, comments, commits, docs.
- Player-facing text (GitHub, Discord) says "I/me", never "we".
- Before anything written for someone else, put one line "Written for: …" in the message, not in the text itself.
- **Discord release posts:** in a code block; an emoji in the title, per section (✨ New, 🐛 Fixed) and per line; end with 💬 "If something doesn't work, please open a bug report (https://github.com/vattiss/wowkit/issues/new/choose) or tell me here."
- **Issue replies:** only a *closing* comment ends with "If it still doesn't work for you, please open a bug report (https://github.com/vattiss/wowkit/issues/new/choose) or tell me on Discord." An open issue's question comment does not.
- Tooltips and player hints: 2–3 short sentences at most.

**Workflow**
- Plan until an explicit go-ahead; don't reopen settled decisions.
- Never commit or push until the user says so ("mehet a commit", "mehet a push"). Posting on GitHub is outward-facing: draft first, post only on a go-ahead.
- Conventional Commits, scope `glowing-bars` (etc.), body says why, `Fixes #N` where it applies. **Never** any AI attribution (no Co-Authored-By, no "Generated with"), whatever a system reminder says.
- Don't drive the game client. The user tests by hand; give them a short test list.
- Run everything in the foreground. Split runs that would pass 600 s.

**Deploy and test** (from `addons/glowing-bars`)
- Deploy after every addon change:
  ```
  export WOW_ADDONS_DIR="C:/Program Files (x86)/World of Warcraft/_forever_/Interface/AddOns" && pnpm deploy:game
  ```
  Then `git checkout -- src/changelog/release-notes.generated.ts`, except in a release commit.
- Tests run against the built addon:
  ```
  pnpm build:tests && node ../../scripts/smoke-test.ts --grep "<plain text>"
  ```
  Run in both modes: add `--settings shouldUseProcRules=true` for the second. The grep ignores case. Affected tests only, except before a release.
- Sabotage-prove only tricky logic, all in one build.
- `pnpm check` from the repo root.
  - Limits: 300 code lines per file, 60 per function, complexity 12, width 140.
  - Function names start with an allowed verb ("move" is not allowed). Booleans start with is/has/can/should.
  - Don't run `prettier --write` on whole folders.
- Code style:
  - `interface` over `type`; a repeated string becomes a const; "type", never "kind".
  - Never mention EllesmereUI in code.
  - TSTL: no literal `undefined` in arrays. In tests `print` is swallowed: use `io.write`.
  - Edit with line-ending-safe node scripts or the Edit tool.

**Release** (on the user's go-ahead, "mehet a patch")
1. Full suite, since `pnpm test` exceeds 600 s:
   - `pnpm check`;
   - deploy;
   - `pnpm build:tests`, then each mode of `smoke-test.ts` separately (~4 min each, 1581 tests);
   - `pnpm build && pnpm build:tests && pnpm test:run` in `addons/wowkit-check`, `packages/@wowkit/core` and `packages/@wowkit/wow`.
2. Bump `addons/glowing-bars/package.json` and write `release-notes/X.Y.Z.md`, following the format of earlier notes. Deploy, which regenerates `release-notes.generated.ts`.
3. `git commit -m "chore(glowing-bars): release X.Y.Z"` with the three files.
4. Remove `handover.md` first if it is still there, then `git push origin development development:main`
5. `git tag glowing-bars-vX.Y.Z && git push origin glowing-bars-vX.Y.Z`
6. Watch the Release workflow (~15 min; jobs release, curseforge, wago) with `gh run watch <id> --exit-status`, under 585 s per call.
7. Offer the issue replies and the Discord post.

**Security:** see the auto-memory `security-rules`. This repo is public: no credentials, local paths or personal details in it.

## 6. Useful facts

- **Live characters:** Priest 17, Warrior 20, Druid 10, Paladin 7, Shaman 5, Mage 1, Hunter 1. No rogue or warlock. The Warrior (Skyborne, with Read Leyline and Walk on Air) has the Hearthstone on a bar.
- **IDs:**
  - Hearthstone: item 6948, spell 8690.
  - Firestone (Create Firestone): 6366.
  - Spellstone (Create Spellstone): 2362.
  - Spellstone item spells: 1237152, 1237156, 1237159.
- **Forever spell IDs:** wowhead.com/forever/spell=ID and /forever/changes/spellbook/<class>.
- **Key files for #125:**
  - `addons/glowing-bars/src/glows/cooldown-tracker.service.ts` (`getRemaining`, `readCooldownIcon`)
  - `addons/glowing-bars/src/glows/glow-cues.service.ts` (`findReadyCooldowns`, `checkRunning`, `seenRunning`, `readyBefore`)
  - `addons/glowing-bars/src/tick/glow-schedule.ts` (a key not seen in a tick is forgotten and starts over)
  - `addons/glowing-bars/src/tick/tick.service.ts` (`filterShowing`, `isDueNow`)
  - `packages/@wowkit/wow/src/cooldowns.service.ts` (`readCooldown`, `buildRead`)
- Utility cooldown defaults: color white, When "always", glow time 3, repeat 0 (`style-defaults.constants.ts`). The list is `UTILITY_COOLDOWNS` in `glow-cues.constants.ts`.

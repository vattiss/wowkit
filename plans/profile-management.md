# Plan: profile management (Glowing Bars)

Status: built on this branch (steps 1 to 7, with the export and import of #93); sharing in chat is the next round.

## Today

- Each character has exactly one profile, named after it ("Me - Forever (Human Priest)"), kept in the account's data.
  The character's own data names it (`profileName`).
- **Copy from** copies another profile's settings into the character's own; the two then live apart.
- **Reset** puts the character's profile back to the defaults; **Delete** removes the profile of a deleted character.
- **Export / Import** (#93, this branch): a profile as a `GB1:` string; imported into the character's profile or kept
  as a profile of its own.
- A character's own settings (what it learned, the welcome, the table's view, its added spells) are never in a profile.

What is missing: a character cannot **switch** to another profile, so several characters cannot **share** one; a
profile cannot be made, named or renamed by the player.

## Goal: the familiar Profiles page (as AceDB's)

1. **Active profile:** a dropdown of every profile; the one picked becomes this character's, after a reload. Several
   characters on one profile share it: a change on one shows on all.
2. **New profile:** a name typed in, starting from the defaults or as a copy of the active one; it becomes active.
3. **Rename** the active profile.
4. **Copy from** and **Reset**, as today.
5. **Delete** any profile that no character uses.
6. **The default for new characters:** a profile marked so; a new character uses it instead of one of its own. None
   marked: as today.
7. **Share** (#93): export and import, with two additions taken from WeakAuras:
   - a **summary before an import**: the source profile's name, how many settings differ from yours, how many added
     spells it brings; nothing changes until Import is clicked;
   - a **larger, multi-line box** to paste into, so a whole string can be seen.

## Design

- **Who uses which profile:** each character's own data names its profile, and no other character can read that. The
  account's data mirrors it (`characters[GUID].profileName`, written at every login), so the window can tell which
  profiles are in use (Delete), and who shares the active one ("Used by: …").
- **Rename** cannot rewrite another character's own data. The account keeps a map of old names to new
  (`renamedProfiles`), followed at that character's next login, then the character's own data is updated.
- **Delete** offers any profile but the active one, also one a character uses: the account cannot tell a character
  deleted in the game from one that has not logged in for a while. The question names who is on it; such a character
  gets its settings back at its next login, from the copy in its own data, in a profile of its own.
- **Switching** changes the character's `profileName` and reloads: the addon reads its settings as it loads, as for
  Copy from today. The settings of the character's own stay with it.
- **Older builds:** the copy of the profile in the character's own data at logout stays as it is, so going back to an
  older build keeps working.
- **Where:** the profile operations in `ProfiledSettingsService` (`@wowkit/ui`); the window's rows in
  `addons/glowing-bars/src/options/` (the Profiles window grows a little: Profile, Share, Characters).

## Steps

1. The mirror of who uses which profile, written at login; tests.
2. Switching the active profile, and sharing it; tests (two characters on one profile, a change seen by both).
3. New profile (from the defaults or a copy), Rename (with the map of old names), Delete of an unused one; tests.
4. The default profile for new characters; tests.
5. The import summary and the multi-line box; tests.
6. A fuzz test: random sequences of switch, new, rename, copy, reset, delete and import, across several characters
   and reloads; every character always lands on a profile that exists, and no setting of a character's own moves.
7. Texts, tooltips (short), README, release notes.

## The window, top to bottom

| Row | What it does |
| --- | --- |
| Active profile | A dropdown of every profile; the one picked is this character's after a question and a reload. |
| Used by | The characters on the active profile ("Anna, Bob"): a change reaches all of them. |
| New profile | A name, then Empty (the defaults) or Copy (of the active one); it becomes active, after a reload. |
| Rename | The active profile's new name, for every character on it. |
| Copy from, Reset | As today, on the active profile. |
| Delete | Any profile but the active one; the question names who is on it, who gets their settings back at their next login. |
| New characters | Their own (the default, as today) or a profile every new character starts on. |
| Share | Export; Import with a larger box, a summary first, and the new profile made active if wanted. |

## Decided (2026-12-01)

- A switch asks first, then reloads, as Copy from and Reset do.
- "New characters use this profile" is in the first round, off by default.
- A profile per talent spec waits for a later round.

## Next round: sharing in chat (as WeakAuras does)

Not started; first a check in the game that addon messages get through on Forever, also in instances.

1. **Share in chat** (Profiles window) puts plain text in the chat box: `[Glowing Bars: Anna's Holy profile]`. The server
   lets no addon link out ("local links only" in Blizzard's LinkUtil handler), so the text is what goes.
2. The receiver's addon turns that text into a clickable link in its own chat (an `addon:` link, local).
3. A click asks the sender's addon for the profile by an addon message (`C_ChatInfo.SendAddonMessage`, `CHAT_MSG_ADDON`);
   the sender answers in pieces of at most 255 characters, at a limited rate.
4. All of it in, the import's summary comes up, then Import: nothing is taken in without the question.

Limits: the sender must be online, and the link lasts until its next reload (the profile is kept in memory at sharing).
Only data asked for, from the player asked, up to a size, is taken; it goes through the checks a pasted string does.

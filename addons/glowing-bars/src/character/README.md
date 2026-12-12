# character/

Services that react to what happens to the player. They ask `tick/` to look again when
something changed (`RefreshService`).

| Service | What it does |
|---|---|
| `idle.service.ts` | When the reminders keep quiet: dead, on a taxi, mounted (each as its switch says), or resting in town. The facts come from `PlayerService`. |
| `equipment.service.ts` | A different weapon or enchant: what the weapon reminder remembered is old. |
| `buff-state.service.ts` | Is a buff up on the player or a party member: what the game shows (`AurasService` of `@wowkit/wow`), the icons of the Cooldown Manager while the game hides it, the buff categories, and the memory. |
| `cooldown-manager.service.ts` | Blizzard's Cooldown Manager, as the player chose: turns it on and hides it, puts what the addon reminds about on display, and offers its icons as places to glow. |
| `buff-memory.service.ts` | Remembers the buffs seen or cast while the client hides the auras in combat, for as long as they last. |
| `hidden-buffs.service.ts` | Buffs the game may keep secret (a dungeon, a raid): whether a missing one proves anything, the lengths learned from the auras, and the chat note when one cannot be followed. |
| `buff-memory-save.service.ts` | Keeps the buff memory through a /reload: saved as the addon logs out, taken back after a reload, dropped after a login (the buffs' times stood still). |
| `aura-watch.service.ts` | Auras and casts: forgets old aura reads, remembers casts. |
| `roster.service.ts` | The party roster changed: read the party again. |
| `blocked-action.service.ts` | The game blocked something this addon did. |

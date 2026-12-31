// A line in the chat when a buff on the player is an older rank than the player knows: it is weaker, and in a fight Blizzard's
// Cooldown Manager does not follow it. Once for each spell until the next login or reload, however often it is put on: who
// casts an older rank on purpose is not told each time. Learning a higher rank, it may come once more. Only the chat, each of
// the two (the player's own, another player's) with a switch of its own, and none for a spell whose old rank is switched
// off in the table (or with the Old rank type off): that is where the player looks to be left alone about ranks.
import type { MessagesService } from "@wowkit/ui";
import { buildNameKey } from "@wowkit/wow";
import type { OlderRankBuff } from "../character/buff-state.service";
import type { AddonLocale } from "../locale/locale.interface";
import { isRankSwitchedOff } from "../settings/rank-switches";
import type { AddonSettingsService } from "../settings/settings.interface";

export class OlderRankBuffNotes {
    /** Spell, by its name's key -> the highest rank the player knew when its line was said. */
    private readonly saidFor = new LuaMap<string, number>();

    constructor(
        private readonly messages: MessagesService,
        private readonly locale: AddonLocale,
        private readonly settings: AddonSettingsService,
    ) {}

    /** `buffs`: undefined when the addon did not look (a fight, idle). */
    sayNew(buffs: OlderRankBuff[] | undefined): void {
        if (buffs === undefined || buffs.length === 0 || !this.settings.get("isOldRankEnabled")) return;
        for (const buff of buffs) {
            const key = buildNameKey(buff.name);
            if ((this.saidFor.get(key) ?? 0) >= buff.best || !this.isSwitchedOn(buff)) continue;
            this.saidFor.set(key, buff.best);
            this.say(buff);
        }
    }

    /** Are its line and the spell's row on the Old ranks tab on? */
    private isSwitchedOn(buff: OlderRankBuff): boolean {
        const isLineOn = this.settings.get(this.isOwn(buff) ? "shouldNoteOwnOlderRankBuffs" : "shouldNoteOthersOlderRankBuffs");
        return isLineOn && !isRankSwitchedOff(this.settings.get("enabledRanks"), buff.name);
    }

    private say(buff: OlderRankBuff): void {
        const text = this.locale.getText(this.isOwn(buff) ? "CHAT_OLDER_RANK_OWN" : "CHAT_OLDER_RANK_OTHER");
        this.messages.say(string.format(text, buff.name, buff.rank, buff.best));
    }

    private isOwn(buff: OlderRankBuff): boolean {
        return buff.caster === "player";
    }
}

// What an ID box's text is, shown beside it as it is typed or dropped in: the spell's (or the item's) icon and name, or that
// there is none; as one line too, for a tip where there is no room beside the box. An item the game has not loaded yet goes
// by its ID until its data comes in.
import { readItemLook, type Rgb, type SpellsService } from "@wowkit/wow";
import type { AddonLocale } from "../locale/locale.interface";
import type { TextKey } from "../locale/texts.constants";

const ICON_SIZE = 16;
const LABEL_WIDTH = 260;
/** The icon of a thing the game gives none for (yet). */
const UNKNOWN_ICON = 134400;
const FOUND_COLOR: Rgb = [1, 1, 1];
const MISSING_COLOR: Rgb = [0.5, 0.5, 0.5];
/** The icon in front of the name, in one line of text. */
const ICON_LINE_FORMAT = "|T%d:16:16|t %s";

/** What the preview shows: a name and its icon, or what is missing (no icon). */
export interface PreviewLook {
    text: string;
    iconId?: number;
}

export class IdPreview {
    protected frame: Frame | undefined;
    private box: EditBox | undefined;
    private icon: Texture | undefined;
    private label: FontString | undefined;
    /** The item asked of the game (once): its data coming in shows it; any other item's is not this one's. */
    private loadingItem: number | undefined;

    constructor(
        protected readonly locale: AddonLocale,
        protected readonly spells: SpellsService,
    ) {}

    /** The preview goes into the frame (hidden with it), right of the box, and follows the box's text. */
    attach(frame: Frame, box: EditBox, labelWidth = LABEL_WIDTH): void {
        this.frame = frame;
        this.box = box;
        const icon = frame.CreateTexture(undefined, "ARTWORK");
        icon.SetSize(ICON_SIZE, ICON_SIZE);
        icon.SetPoint("LEFT", box, "RIGHT", 6, 0);
        const label = frame.CreateFontString(undefined, "OVERLAY", "GameFontHighlightSmall");
        label.SetPoint("LEFT", icon, "RIGHT", 4, 0);
        label.SetWidth(labelWidth);
        label.SetJustifyH("LEFT");
        label.SetWordWrap(false);
        this.icon = icon;
        this.label = label;
        box.HookScript("OnTextChanged", () => this.refresh());
        // An item's name and icon come in later the first time
        frame.RegisterEvent("GET_ITEM_INFO_RECEIVED");
        frame.SetScript("OnEvent", (_frame, _event, itemId) => {
            if (itemId === this.loadingItem) this.refresh();
        });
    }

    /** What the text is, in one line: the icon in front of the name. */
    describeLine(text: string): string {
        const look = this.findLook(text);
        return look.iconId !== undefined ? string.format(ICON_LINE_FORMAT, look.iconId, look.text) : look.text;
    }

    /** Its icon at x of the frame it is in, instead of beside the box. */
    protected setPosition(x: number): void {
        if (this.frame === undefined) return;
        this.icon?.ClearAllPoints();
        this.icon?.SetPoint("LEFT", this.frame, "LEFT", x, 0);
    }

    /** Shows what the box's text is now. */
    refresh(): void {
        const { box, icon, label } = this;
        if (box === undefined || icon === undefined || label === undefined) return;
        const text = strtrim(box.GetText() ?? "");
        const look = text !== "" ? this.findLook(text) : undefined;
        label.SetShown(look !== undefined);
        icon.SetShown(look?.iconId !== undefined);
        if (look === undefined) return;
        if (look.iconId !== undefined) icon.SetTexture(look.iconId as unknown as string);
        label.SetText(look.text);
        const [red, green, blue] = look.iconId !== undefined ? FOUND_COLOR : MISSING_COLOR;
        label.SetTextColor(red, green, blue);
    }

    /** What the text is: a spell by its ID. */
    protected findLook(text: string): PreviewLook {
        const id = tonumber(text);
        return id !== undefined ? this.readSpell(id) : this.describeMissing("PREVIEW_NO_SPELL");
    }

    protected readSpell(spellId: number): PreviewLook {
        const name = this.spells.getSpellLabel(spellId);
        if (name === undefined) return this.describeMissing("PREVIEW_NO_SPELL");
        return { text: name, iconId: this.spells.getSpellInfo(spellId)?.iconID ?? UNKNOWN_ICON };
    }

    /** An item's name and icon; by its ID, asked of the game, until it has them. */
    protected readItem(itemId: number): PreviewLook {
        const { name, iconId } = readItemLook(itemId);
        if (name === undefined && itemId !== this.loadingItem) {
            this.loadingItem = itemId;
            pcall(C_Item.RequestLoadItemDataByID, itemId);
        }
        return { text: name ?? string.format(this.locale.getText("PREVIEW_ITEM"), itemId), iconId: iconId ?? UNKNOWN_ICON };
    }

    protected describeMissing(text: TextKey): PreviewLook {
        return { text: this.locale.getText(text) };
    }
}

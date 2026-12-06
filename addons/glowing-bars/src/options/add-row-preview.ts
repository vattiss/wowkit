// What the table's add row would add, shown right of Add as it is typed or dropped in: the spell's or the item's icon and
// name, or that there is none. An item the game has not loaded yet goes by its ID until its data comes in.
import { isKnownItem, readItemLook, type Rgb, type SpellsService } from "@wowkit/wow";
import type { AddonLocale } from "../locale/locale.interface";
import type { TextKey } from "../locale/texts.constants";
import type { ProcAdd } from "./proc-add";

const ICON_SIZE = 16;
const LABEL_WIDTH = 260;
/** The icon of a thing the game gives none for (yet). */
const UNKNOWN_ICON = 134400;
const FOUND_COLOR: Rgb = [1, 1, 1];
const MISSING_COLOR: Rgb = [0.5, 0.5, 0.5];

/** What the preview shows: a name and its icon, or what is missing (no icon). */
interface PreviewLook {
    text: string;
    iconId?: number;
}

export class AddRowPreview {
    private frame: Frame | undefined;
    private box: EditBox | undefined;
    private icon: Texture | undefined;
    private label: FontString | undefined;
    /** How the box is read: the type picked, and the proc rows' way while the row adds one. */
    private reminderType = "";
    private procAdd: ProcAdd | undefined;
    /** The item asked of the game (once): its data coming in shows it; any other item's is not this one's. */
    private loadingItem: number | undefined;

    constructor(
        private readonly locale: AddonLocale,
        private readonly spells: SpellsService,
    ) {}

    /** The preview goes into the add row, and follows its ID box. */
    attach(frame: Frame, box: EditBox): void {
        this.frame = frame;
        this.box = box;
        const icon = frame.CreateTexture(undefined, "ARTWORK");
        icon.SetSize(ICON_SIZE, ICON_SIZE);
        const label = frame.CreateFontString(undefined, "OVERLAY", "GameFontHighlightSmall");
        label.SetPoint("LEFT", icon, "RIGHT", 4, 0);
        label.SetWidth(LABEL_WIDTH);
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

    /** It shows at x, read for the type picked (by the proc rows' way, when given). */
    show(reminderType: string, procAdd: ProcAdd | undefined, x: number): void {
        this.reminderType = reminderType;
        this.procAdd = procAdd;
        if (this.frame === undefined) return;
        this.icon?.ClearAllPoints();
        this.icon?.SetPoint("LEFT", this.frame, "LEFT", x, 0);
        this.refresh();
    }

    private refresh(): void {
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

    /** Read as Add reads it: a proc row's spell or item, an item's ID for the low stock, a spell's ID for the others. */
    private findLook(text: string): PreviewLook {
        if (this.procAdd !== undefined) {
            const target = this.procAdd.findTarget(text);
            if (target === undefined) return this.describeMissing("PREVIEW_NOT_FOUND");
            return target.itemId !== undefined ? this.readItem(target.itemId) : this.readSpell(target.spellId);
        }
        const id = tonumber(text);
        if (this.reminderType === "lowStock")
            return id !== undefined && isKnownItem(id) ? this.readItem(id) : this.describeMissing("PREVIEW_NO_ITEM");
        return id !== undefined ? this.readSpell(id) : this.describeMissing("PREVIEW_NO_SPELL");
    }

    private readSpell(spellId: number): PreviewLook {
        const name = this.spells.getSpellLabel(spellId);
        if (name === undefined) return this.describeMissing("PREVIEW_NO_SPELL");
        return { text: name, iconId: this.spells.getSpellInfo(spellId)?.iconID ?? UNKNOWN_ICON };
    }

    /** An item's name and icon; by its ID, asked of the game, until it has them. */
    private readItem(itemId: number): PreviewLook {
        const { name, iconId } = readItemLook(itemId);
        if (name === undefined && itemId !== this.loadingItem) {
            this.loadingItem = itemId;
            pcall(C_Item.RequestLoadItemDataByID, itemId);
        }
        return { text: name ?? string.format(this.locale.getText("PREVIEW_ITEM"), itemId), iconId: iconId ?? UNKNOWN_ICON };
    }

    private describeMissing(text: TextKey): PreviewLook {
        return { text: this.locale.getText(text) };
    }
}

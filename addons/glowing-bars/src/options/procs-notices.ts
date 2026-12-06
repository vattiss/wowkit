// What the Procs tab says under its switch while the proc rules are on (beta): a one-time note for a player whose own rules
// were converted (with the spells marked to check), and the Suggested card of the class's new built-in rows: one click each
// switches one on, Dismiss leaves them off for good. An item's offer shows while the item is in the bags.
import type { PlayerService, SpellsService } from "@wowkit/wow";
import type { AddonLocale } from "../locale/locale.interface";
import type { AddonSettingsService } from "../settings/settings.interface";
import type { ProcRulesService } from "../glows/proc-rules.service";
import type { ProcRowsEdits } from "../glows/proc-rows-edits";
import { listClassRows } from "../glows/proc-rows.constants";
import type { ProcRow } from "../glows/proc-rows.interface";
import { listOfferedRows } from "../glows/proc-rows-offers";
import { describeRowSpell, isRowShown } from "../glows/proc-look-row";

const NOTE_HEIGHT = 40;
const CARD_HEIGHT = 30;
const BUTTON_HEIGHT = 22;
const OFFER_WIDTH = 140;
const SMALL_WIDTH = 80;

export class ProcsNotices {
    private holder: Frame | undefined;
    private note: FontString | undefined;
    private noteDone: Button | undefined;
    private cardTitle: FontString | undefined;
    private readonly offers: Button[] = [];
    private dismiss: Button | undefined;

    constructor(
        private readonly locale: AddonLocale,
        private readonly settings: AddonSettingsService,
        private readonly procRules: ProcRulesService,
        private readonly edits: ProcRowsEdits,
        private readonly spells: SpellsService,
        private readonly player: PlayerService,
    ) {}

    /** The note and the card at `top` of the content, `left` in, this wide; returns where they end. */
    draw(content: Frame, top: number, left: number, width: number): number {
        if (!this.procRules.isOn()) {
            this.hide();
            return top;
        }
        const holder = this.holder ?? this.create(content);
        holder.ClearAllPoints();
        holder.SetPoint("TOPLEFT", content, "TOPLEFT", left, -top);
        const noteHeight = this.fillNote(width);
        const cardHeight = this.fillCard(noteHeight, width);
        holder.SetSize(width, math.max(1, noteHeight + cardHeight));
        holder.Show();
        return top + noteHeight + cardHeight;
    }

    hide(): void {
        this.holder?.Hide();
    }

    /** The note, while it was not read and the player had rules of their own converted; returns its height. */
    private fillNote(width: number): number {
        const saved = this.settings.get("procRows");
        const isShown = saved.isNoteDone !== true && this.procRules.hasOldRules();
        this.note!.SetShown(isShown);
        this.noteDone!.SetShown(isShown);
        if (!isShown) return 0;
        const names = (saved.checkSpells ?? []).map((spellId) => this.spells.getSpellLabel(spellId) ?? string.format("%d", spellId));
        const marked = names.length > 0 ? ` ${string.format(this.locale.getText("NOTE_CHECK_SPELLS"), names.join(", "))}` : "";
        this.note!.SetWidth(width - SMALL_WIDTH - 10);
        this.note!.SetText(`${this.locale.getText("NOTE_CONVERTED")}${marked}`);
        return NOTE_HEIGHT;
    }

    /** The card of the class's offered rows, under the note, on as many lines as they need; returns its height. */
    private fillCard(top: number, width: number): number {
        const rows = this.listShownOffers();
        for (let i = rows.length; i < this.offers.length; i++) this.offers[i]!.Hide();
        const isShown = rows.length > 0;
        this.cardTitle!.SetShown(isShown);
        this.dismiss!.SetShown(isShown);
        if (!isShown) return 0;
        const [className] = UnitClass("player");
        this.cardTitle!.SetPoint("TOPLEFT", this.holder!, "TOPLEFT", 0, -(top + 4));
        this.cardTitle!.SetText(string.format(this.locale.getText("SUGGESTED_FOR"), className ?? ""));
        const titleWidth = (this.cardTitle!.GetStringWidth() as number | undefined) ?? 120;
        // Dismiss takes the place after the last offer
        const perLine = math.max(2, math.floor((width - titleWidth - 10) / (OFFER_WIDTH + 6)));
        const setPlace = (button: Button, index: number) => {
            const [line, column] = [math.floor(index / perLine), index % perLine];
            button.SetPoint("TOPLEFT", this.holder!, "TOPLEFT", titleWidth + 10 + column * (OFFER_WIDTH + 6), -(top + line * CARD_HEIGHT));
        };
        rows.forEach((row, index) => {
            const offer = this.offers[index] ?? this.createOffer(index);
            offer.ClearAllPoints();
            setPlace(offer, index);
            offer.SetText(string.format(this.locale.getText("BTN_OFFER"), describeRowSpell(this.spells, row.spellId) ?? row.id));
            offer.Show();
        });
        this.dismiss!.ClearAllPoints();
        setPlace(this.dismiss!, rows.length);
        return math.ceil((rows.length + 1) / perLine) * CARD_HEIGHT;
    }

    /** The offers on the card: an item's while it is in the bags. */
    private listShownOffers(): ProcRow[] {
        return this.listOffered().filter((row) => isRowShown(row));
    }

    /** The class's new rows offered and still switched off (Dismiss leaves off those not shown too). */
    private listOffered(): ProcRow[] {
        const switches = this.settings.get("enabledSpells");
        const rows = listClassRows(this.player.getClassToken());
        return listOfferedRows(this.settings.get("procRows"), rows, (row) => switches[this.procRules.findRowSwitchKey(row)] === false);
    }

    private create(content: Frame): Frame {
        const holder = CreateFrame("Frame", undefined, content);
        this.holder = holder;
        const note = holder.CreateFontString(undefined, "OVERLAY", "GameFontHighlightSmall");
        note.SetPoint("TOPLEFT", holder, "TOPLEFT", 0, 0);
        note.SetJustifyH("LEFT");
        this.note = note;
        this.noteDone = this.createButton(holder, this.locale.getText("BTN_GOT_IT"), SMALL_WIDTH, () => this.edits.markNoteDone());
        this.noteDone.SetPoint("TOPRIGHT", holder, "TOPRIGHT", 0, 0);
        this.cardTitle = holder.CreateFontString(undefined, "OVERLAY", "GameFontNormal");
        this.dismiss = this.createButton(holder, this.locale.getText("BTN_DISMISS"), SMALL_WIDTH, () =>
            this.edits.resolveOffers(
                this.listOffered().map((row) => row.id),
                [],
            ),
        );
        return holder;
    }

    /** A button of the card: it switches its row on. */
    private createOffer(index: number): Button {
        const offer = this.createButton(this.holder!, "", OFFER_WIDTH, () => {
            const row = this.listShownOffers()[index];
            if (row !== undefined) this.edits.resolveOffers([row.id], [this.procRules.findRowSwitchKey(row)]);
        });
        this.offers[index] = offer;
        return offer;
    }

    private createButton(holder: Frame, text: string, width: number, onClick: (this: void) => void): Button {
        const button = CreateFrame("Button", undefined, holder, "UIPanelButtonTemplate");
        button.SetSize(width, BUTTON_HEIGHT);
        button.SetText(text);
        button.SetScript("OnClick", onClick);
        return button;
    }
}

// Reagents of the group buffs (classic item IDs; the English name is a fallback for the tooltip
// check when the client has not loaded the item yet), and the items a spell makes that run low the same way (a mana gem).
import { Druid, Mage, ManaGems, Paladin, Priest, Reagents } from "@wowkit/wow-data";
import type { Reagent } from "./reagent.interface";

export const REAGENTS: Reagent[] = [
    { itemId: Reagents.HolyCandle, name: "Holy Candle", classToken: "PRIEST", spells: [Priest.PrayerOfFortitude[0]!] },
    {
        itemId: Reagents.SacredCandle,
        name: "Sacred Candle",
        classToken: "PRIEST",
        spells: [Priest.PrayerOfFortitude[1]!, ...Priest.PrayerOfSpirit, ...Priest.PrayerOfShadowProtection],
    },
    { itemId: Reagents.WildBerries, name: "Wild Berries", classToken: "DRUID", spells: [Druid.GiftOfTheWild[0]!] },
    { itemId: Reagents.WildThornroot, name: "Wild Thornroot", classToken: "DRUID", spells: [Druid.GiftOfTheWild[1]!] },
    { itemId: Reagents.ArcanePowder, name: "Arcane Powder", classToken: "MAGE", spells: [...Mage.ArcaneBrilliance] },
    {
        itemId: Reagents.SymbolOfKings,
        name: "Symbol of Kings",
        classToken: "PALADIN",
        spells: [...Paladin.GreaterBlessingMight, ...Paladin.GreaterBlessingKings, ...Paladin.GreaterBlessingWisdom],
    },
    // One a cast, and rarely cast: a stack of 5 lasts
    {
        itemId: Reagents.SymbolOfDivinity,
        name: "Symbol of Divinity",
        classToken: "PALADIN",
        spells: [Paladin.DivineIntervention],
        defaultLimit: 5,
    },
    // Made by their spells, not used: one of each can be carried, and it is low when there is none
    ...[
        { itemId: ManaGems.Agate, name: "Mana Agate", spell: Mage.ConjureManaAgate },
        { itemId: ManaGems.Jade, name: "Mana Jade", spell: Mage.ConjureManaJade },
        { itemId: ManaGems.Citrine, name: "Mana Citrine", spell: Mage.ConjureManaCitrine },
        { itemId: ManaGems.Ruby, name: "Mana Ruby", spell: Mage.ConjureManaRuby },
    ].map(({ itemId, name, spell }) => ({ itemId, name, classToken: "MAGE", spells: [spell], defaultLimit: 1, isMadeBySpell: true })),
];

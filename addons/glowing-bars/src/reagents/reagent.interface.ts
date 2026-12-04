export interface Reagent {
    itemId: number;
    name: string;
    /** The class whose group buffs use it ("PRIEST"). */
    classToken: string;
    /** The spells that use it. */
    spells: number[];
    /** How few of it is running low until the player sets a limit on its rows; none: the limit of its type. */
    defaultLimit?: number;
    /**
     * Its spells make it, not use it (a mana gem): their tooltip names no reagent, and they can be cast without it. They run
     * low as its count does.
     */
    isMadeBySpell?: boolean;
}

/** A reagent and how many of it the player has. */
/** A reagent running low. */
export interface LowReagent {
    /** The spell of the player that uses it; the look of its row goes by this. */
    spellId: number;
    name: string;
    count: number;
}

export interface ReagentStock extends LowReagent {
    reagent: Reagent;
}

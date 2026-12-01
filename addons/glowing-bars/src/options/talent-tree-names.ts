// The words of the talent trees in the table (the Talent column, the proc rules' My talent tree): each tree by the name the
// client gives it, in the player's language; "Tree 2" where it names none.
import { readTalentTreeName } from "@wowkit/wow";
import type { AddonLocale } from "../locale/locale.interface";
import type { TextKey } from "../locale/texts.constants";

/** What a tree is called when the client names none. */
const TREE_TEXTS: TextKey[] = ["TREE_1", "TREE_2", "TREE_3"];

/** The name of the player's talent tree by its place (1 to 3); "?" for any other number. */
export function findTreeName(tree: number | undefined, locale: AddonLocale): string {
    if (tree === undefined || tree < 1 || tree > 3) return "?";
    return readTalentTreeName(tree) ?? locale.getText(TREE_TEXTS[tree - 1]!);
}

/** A choice of the Talent column: Any for 0, else the tree's name. */
export function findTalentChoiceName(tree: number | undefined, locale: AddonLocale): string {
    return tree === undefined || tree === 0 ? locale.getText("TALENT_ANY") : findTreeName(tree, locale);
}

/**
 * A name cut to fit a narrow button: longer than `length` letters, it ends with a full stop after the first ones. Counted in
 * whole letters, not bytes: a letter of another alphabet (Cyrillic, Korean, an accented one) takes two to four bytes.
 */
export function trimLabel(text: string, length: number): string {
    let letters = 0;
    let lastStart = 0;
    for (let index = 1; index <= text.length; index++) {
        // A letter starts at any byte but a continuation byte (128 to 191)
        const byte = string.byte(text, index);
        if (byte >= 128 && byte < 192) continue;
        letters++;
        if (letters === length) lastStart = index;
    }
    return letters > length ? `${text.substring(0, lastStart - 1)}.` : text;
}

// A row's Glow on, by brute force: every place (none chosen, Both, Action bars, Cooldown Manager) with every access to the
// Cooldown Manager, the window shown or kept out of sight, its glow switch on or off, and the spell on a button or not.
// The button glows unless the row says Cooldown Manager; the icon glows where the addon may touch the window and it is on
// the screen: always for Cooldown Manager, for Both only with the window's switch on, never for Action bars.
import { createWorld, describe, expect, type FakeFrame, INNER_FIRE, it, learnSpell, playAs, PRIEST } from "@wowkit/test-kit";

/** "default": none chosen. */
const PLACES = ["default", "both", "bars", "icons"] as const;
const ACCESSES = ["full", "readOnly", "off"] as const;
const WINDOW_ICONS = ["show", "hide"] as const;

interface Case {
    place: (typeof PLACES)[number];
    access: (typeof ACCESSES)[number];
    windowIcons: (typeof WINDOW_ICONS)[number];
    isSwitchOn: boolean;
    isOnBar: boolean;
}

function listCases(): Case[] {
    const cases: Case[] = [];
    for (const place of PLACES)
        for (const access of ACCESSES)
            for (const windowIcons of WINDOW_ICONS)
                for (const isSwitchOn of [true, false])
                    for (const isOnBar of [true, false]) cases.push({ place, access, windowIcons, isSwitchOn, isOnBar });
    return cases;
}

function describeCase(each: Case): string {
    return `${each.place} ${each.access} ${each.windowIcons} switch=${tostring(each.isSwitchOn)} bar=${tostring(each.isOnBar)}`;
}

/** The glows that are the addon's own frames beside an icon. */
function countIconGlows(frames: FakeFrame[]): number {
    return frames.filter(
        (frame) =>
            frame.parent?.parent === (UIParent as unknown as FakeFrame) &&
            frame.template === "ActionButtonSpellAlertTemplate" &&
            frame.isShown,
    ).length;
}

describe("a row's Glow on, by brute force", () => {
    it("lights the button and the icon just where its place, the access and the window allow", () => {
        const wrong: string[] = [];
        for (const each of listCases()) {
            const world = createWorld(
                (state) => {
                    playAs(state, PRIEST);
                    learnSpell(state, INNER_FIRE);
                    if (each.isOnBar) state.bars[1] = INNER_FIRE.id;
                    state.trackedBuffs.push({ spellId: INNER_FIRE.id, isActive: false });
                },
                {
                    isCooldownManagerSetUp: true,
                    cooldownManagerAccess: each.access,
                    trackedBuffsIcons: each.windowIcons,
                    barsThatGlow: { trackedBuffs: each.isSwitchOn },
                    styles: each.place !== "default" ? { missingBuff: { glowOn: each.place } } : {},
                },
            );
            world.advance(3);
            const isWindowUsable = each.access !== "off" && each.windowIcons === "show";
            const wantButton = each.isOnBar && each.place !== "icons" ? 1 : 0;
            const wantIcon = isWindowUsable && (each.place === "icons" || (each.place !== "bars" && each.isSwitchOn)) ? 1 : 0;
            const [button, icon] = [world.glowsOn(1), countIconGlows(world.frames)];
            if (button !== wantButton || icon !== wantIcon) {
                wrong.push(`${describeCase(each)}: button ${button} (want ${wantButton}), icon ${icon} (want ${wantIcon})`);
            }
        }
        expect(`${wrong.length} wrong: ${wrong.join(" | ")}`).toBe("0 wrong: ");
    });
});

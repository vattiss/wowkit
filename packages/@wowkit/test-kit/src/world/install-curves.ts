// The client's options (CVars), the talents, the stable, and the curves the client evaluates over hidden values.
import type { ClientState } from "./client-state";
import { defineNamespace, defineValues, fake } from "./define";
import { createInertObject } from "./frames";
import { isSecretValue, SECRET_VALUE } from "./secret-value";

/**
 * A curve through its points, like the client's LuaCurveObject (its methods are called with the object: method syntax):
 * linear, or of steps (Enum.LuaCurveType.Step, 1), each point's value until the next.
 */
function createCurve(): LuaCurveObject {
    const points: [x: number, y: number][] = [];
    let isStep = false;
    return fake<LuaCurveObject>({
        SetType(curveType: number) {
            isStep = curveType === 1;
        },
        AddPoint(x: number, y: number) {
            points.push([x, y]);
            points.sort((a, b) => a[0] - b[0]);
        },
        Evaluate(x: number) {
            if (points.length === 0) return 0;
            if (x <= points[0]![0]) return points[0]![1];
            for (let i = 1; i < points.length; i++) {
                const [x1, y1] = points[i]!;
                const [x0, y0] = points[i - 1]!;
                if (x < x1 && isStep) return y0;
                if (x <= x1) return x1 === x0 || isStep ? y1 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
            }
            return points[points.length - 1]![1];
        },
    });
}

/**
 * The tables an addon serialized, kept for every world of the run: a string shared from one world (an exported profile)
 * reads back in another. Each is kept as a copy, and read back as one, as the bytes of real CBOR would be.
 */
const serialized: unknown[] = [];

function copyData(value: unknown): unknown {
    if (type(value) !== "table") return value;
    const copy: Record<string, unknown> = {};
    for (const [key, each] of pairs(value as object)) copy[key as string] = copyData(each);
    return copy;
}

/** The windows of the Cooldown Manager: the icons of the tracked buffs are in the first buff window, an icon's cooldown ID is its spell's. */
function installCooldownViewers(state: ClientState): void {
    // The compression and the Base64 leave a string as it is; the CBOR is a token of a kept copy ("cbor:3"). The
    // Cooldown Manager's own saved layouts read back as the state has them
    let written: { [field: number]: unknown } | undefined;
    defineNamespace<typeof C_EncodingUtil>("C_EncodingUtil", {
        DecodeBase64: (source) => source,
        EncodeBase64: (source) => source,
        DecompressString: (source) => source,
        CompressString: (source) => source,
        DeserializeCBOR: (source) => {
            const [index] = string.match(source, "^cbor:(%d+)$");
            if (index !== undefined) return copyData(serialized[tonumber(index)! - 1]);
            return source === "saved" ? state.layoutData : undefined;
        },
        SerializeCBOR: (value) => {
            written = value as { [field: number]: unknown };
            serialized.push(copyData(value));
            return `cbor:${serialized.length}`;
        },
    });
    defineNamespace<typeof C_UI>("C_UI", {
        Reload: () => {
            state.reloads += 1;
        },
    });
    defineNamespace<typeof C_EditMode>("C_EditMode", {
        GetLayouts: () => state.editModeLayouts,
        SaveLayouts: (saved) => {
            state.editModeLayouts = saved;
            state.editModeSaves += 1;
        },
    });
    defineNamespace<typeof C_CooldownViewer>("C_CooldownViewer", {
        GetCooldownViewerCooldownInfo: (cooldownID) => {
            const entry = state.buffCatalog.find((buff) => buff.spellId === cooldownID);
            const isHidden = entry?.isHiddenByDefault === true;
            return fake<CooldownViewerCooldown>({
                cooldownID,
                spellID: cooldownID,
                flags: (isHidden ? 2 : 0) as Enum.CooldownSetSpellFlags,
                linkedSpellIDs: state.linkedSpells[cooldownID] ?? [],
                selfAura: state.trackedBuffs.find((buff) => buff.spellId === cooldownID)?.isOwnBuff === true,
                isKnown: entry?.isKnown !== false,
            });
        },
        GetGroupBuffItems: () => [],
        GetLayoutData: () => (state.layoutData === undefined ? "" : "1|saved"),
        SetLayoutData: () => {
            state.layoutData = written;
            state.viewerSaves += 1;
        },
        GetCooldownViewerCategorySet: (category) =>
            state.buffCatalog.filter((buff) => (buff.isInSpellsTab === true ? category === 1 : category === 2)).map((buff) => buff.spellId),
    });
    /** The icon of a buff: the same frame each time, as the window's are. */
    const icons = new LuaMap<object, Record<string, unknown>>();
    const barIcons = new LuaMap<object, Record<string, unknown>>();
    const findIcon = (buff: ClientState["trackedBuffs"][number], isInSpells: boolean) => {
        const icon = icons.get(buff) ?? createInertObject<Record<string, unknown>>();
        icons.set(buff, icon);
        icon.cooldownID = buff.spellId;
        icon.auraInstanceID = isInSpells && buff.isActive ? 1 : undefined;
        icon.auraDataUnit = buff.unit;
        addKeptAura(icon, buff);
        icon.IsActive = (_self: unknown) =>
            buff.isActiveSecret === true ? (SECRET_VALUE as unknown as boolean) : isInSpells ? true : buff.isActive;
        icon.isOnActualCooldown = buff.isOnCooldown;
        icon.IsVisible = (_self: unknown) => buff.isDrawn !== false;
        icon.GetEffectiveAlpha = (_self: unknown) => buff.effectiveAlpha ?? 1;
        icon.GetFrameLevel = (_self: unknown) => 1;
        icon.SetAlpha = (_self: unknown, alpha: number) => {
            buff.iconAlpha = alpha;
        };
        // A bar's own icon, at its end: the same object each time
        if (buff.isBar === true) {
            const barIcon = barIcons.get(buff) ?? createInertObject<Record<string, unknown>>();
            barIcons.set(buff, barIcon);
            barIcon.IsVisible = (_self: unknown) => buff.isDrawn !== false;
            barIcon.GetEffectiveAlpha = (_self: unknown) => buff.effectiveAlpha ?? 1;
            barIcon.GetFrameLevel = (_self: unknown) => 1;
            icon.Icon = barIcon;
        }
        return icon;
    };
    const createViewer = (name: string, kind: "empty" | "bars" | "buffs" | "spells") => ({
        SetAlpha(alpha: number) {
            state.viewerAlpha = alpha;
            state.windowAlphas[name] = alpha;
        },
        IsVisible() {
            return !state.hiddenViewers.includes(name);
        },
        itemFramePool: {
            EnumerateActive() {
                let index = 0;
                const buffs = state.trackedBuffs.filter((buff) =>
                    kind === "empty"
                        ? false
                        : kind === "bars"
                          ? buff.isBar === true
                          : buff.isBar !== true && (buff.isInSpellsTab === true) === (kind === "spells"),
                );
                return () => {
                    const buff = buffs[index];
                    index += 1;
                    if (buff === undefined) return undefined;
                    return findIcon(buff, kind === "spells");
                };
            },
        },
    });
    const provider = {
        GetLayoutManager() {
            return state.isViewerDataLoaded ? {} : false;
        },
    };
    defineValues({
        // The game's command that opens the settings window
        SLASH_COOLDOWNMANAGER1: "/cdm",
        SLASH_RELOADUI1: "/reload",
        CooldownViewerUtil: { GetCurrentClassAndSpecTag: () => state.viewerLayout },
        CooldownViewerSettings: {
            GetDataProvider() {
                return provider;
            },
            IsShown: () => state.isViewerSettingsShown,
            Show: () => {
                state.isViewerSettingsShown = true;
            },
            Hide: () => {
                state.isViewerSettingsShown = false;
            },
        },
        EssentialCooldownViewer: createViewer("EssentialCooldownViewer", "empty"),
        UtilityCooldownViewer: createViewer("UtilityCooldownViewer", "spells"),
        BuffIconCooldownViewer: createViewer("BuffIconCooldownViewer", "buffs"),
        BuffBarCooldownViewer: createViewer("BuffBarCooldownViewer", "bars"),
        EditModePresetLayoutManager: {
            GetCopyOfPresetLayouts: () => [
                fake<EditModeLayoutInfo>({ layoutName: "Modern", layoutType: Enum.EditModeLayoutType.Preset, systems: [] }),
                fake<EditModeLayoutInfo>({ layoutName: "Classic", layoutType: Enum.EditModeLayoutType.Preset, systems: [] }),
            ],
        },
    });
}

export function installCurves(state: ClientState): void {
    defineNamespace<typeof C_CurveUtil>("C_CurveUtil", { CreateCurve: createCurve });
    defineNamespace<typeof C_CVar>("C_CVar", {
        GetCVarBool: (name) => state.cvars[name] === true,
        SetCVar: (name, value) => {
            state.cvars[name] = value === "1";
            return true;
        },
    });
    installCooldownViewers(state);
    // No talents spent (a low level character): the role stays as picked
    defineNamespace<typeof C_SpecializationInfo>("C_SpecializationInfo", {
        GetSpecializationInfo: () => $multi(0, undefined, undefined, undefined, undefined, undefined, 0, undefined, 0, false),
    });
    // A hunter has a pet in stable slot 1 when the test gave one
    defineNamespace<typeof C_StableInfo>("C_StableInfo", {
        GetStablePetInfo: () => (state.pet !== undefined ? fake<PetInfo>({}) : undefined),
    });
}

/** A buff of stacks: the aura Blizzard keeps on its icon, its ID secret with them in a fight. */
function addKeptAura(icon: Record<string, unknown>, buff: ClientState["trackedBuffs"][number]): void {
    if (buff.applications === undefined && buff.isAuraDataSecret !== true) return;
    const isHidden = buff.isAuraDataSecret === true || isSecretValue(buff.applications);
    icon.auraInstanceID = buff.isActive ? (isHidden ? SECRET_VALUE : 1) : undefined;
    const cached = buff.isAuraDataSecret === true ? SECRET_VALUE : { applications: buff.applications };
    icon.auraDataCached = buff.isActive ? cached : undefined;
}

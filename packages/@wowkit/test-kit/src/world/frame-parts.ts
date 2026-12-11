// The parts of the fake frames a glow's gate uses (see glow-gate.utils): the regions of a frame, the masks on its textures,
// a status bar's range and value; and whether a texture shows through its masks.
import type { FakeFrame } from "./frames";
import { readHiddenNumber } from "./secret-value";

/** The most masks the game puts on one texture. */
const MAX_MASKS = 3;

/** Every texture refuses a mask, as one the game will not mask: a spec turns it on, each new world off. */
let areMasksRefused = false;

/** Makes every texture refuse a mask from now on (or not). */
export function setMasksRefused(isRefused: boolean): void {
    areMasksRefused = isRefused;
}

/** Makes a texture (or a mask) in a frame. */
type CreateTexture = (parent: FakeFrame, frameType?: string) => FakeFrame;

/** A texture's own methods: the file it is given, its look, and its masks. */
export function addTextureParts(texture: FakeFrame): FakeFrame {
    const parts = texture as FakeFrame & {
        SetTexture(file: string): void;
        SetDesaturated(isDesaturated: boolean): void;
        SetVertexColor(...color: number[]): void;
    };
    parts.SetTexture = (file) => {
        texture.file = file;
    };
    parts.SetDesaturated = (isDesaturated) => {
        texture.isDesaturated = isDesaturated;
    };
    parts.SetVertexColor = (...color) => {
        texture.vertexColor = color;
    };
    (texture as FakeFrame & { AddMaskTexture(mask: FakeFrame): void }).AddMaskTexture = (mask) => {
        if (areMasksRefused) error("Texture cannot take a mask texture");
        // As the game: a texture takes 3 masks at most
        if ((texture.masks ?? []).length >= MAX_MASKS) error("Texture already has the maximum number of mask textures (3)");
        texture.masks = [...(texture.masks ?? []), mask];
    };
    return texture;
}

/** Its textures and texts as the game lists them (GetRegions), what kind each is, and the masks it makes. */
export function addRegions(frame: FakeFrame, createTexture: CreateTexture): void {
    const parts = frame as FakeFrame & {
        GetRegions(): LuaMultiReturn<FakeFrame[]>;
        IsObjectType(kind: string): boolean;
        CreateMaskTexture(): FakeFrame;
    };
    parts.GetRegions = () => {
        // Read raw: the frame answers any other field with a method that does nothing
        const flipbooks = (["ProcStartFlipbook", "ProcLoopFlipbook", "ProcAltGlow"] as const)
            .map((key) => rawget(frame, key) as FakeFrame | undefined)
            .filter((part) => part !== undefined);
        return $multi(...frame.textures, ...flipbooks, ...frame.fontStrings);
    };
    parts.IsObjectType = (kind) => frame.frameType === kind;
    // A mask is one of the frame's regions too, as the game lists them
    parts.CreateMaskTexture = () => {
        const mask = createTexture(frame, "MaskTexture");
        frame.textures.push(mask);
        return mask;
    };
}

/** A status bar: its range, its value, and the fill texture whose edge the value moves. */
export function addStatusBar(bar: FakeFrame, createTexture: CreateTexture): void {
    const parts = bar as FakeFrame & {
        SetStatusBarTexture(file: string): void;
        GetStatusBarTexture(): FakeFrame | undefined;
        SetMinMaxValues(min: number, max: number): void;
        SetValue(value: unknown): void;
    };
    // The fill is one of the bar's regions, as the game lists them; a new one takes the old one's place
    parts.SetStatusBarTexture = (file) => {
        bar.textures = bar.textures.filter((texture) => texture !== bar.fill);
        bar.fill = createTexture(bar);
        bar.fill.file = file;
        bar.textures.push(bar.fill);
    };
    parts.GetStatusBarTexture = () => bar.fill;
    parts.SetMinMaxValues = (min, max) => {
        bar.barMin = min;
        bar.barMax = max;
    };
    parts.SetValue = (value) => {
        bar.barValue = value;
    };
}

/**
 * Does the texture show through its masks? A mask riding a status bar's fill (see glow-gate.utils) covers it at the bar's
 * top only, its value compared as the game would, a secret one too; any other mask lets it show.
 */
export function isShownThroughMasks(texture: FakeFrame): boolean {
    return (texture.masks ?? []).every((mask) => {
        const bar = mask.anchor?.parent;
        if (bar === undefined || bar.fill !== mask.anchor || bar.barMax === undefined) return true;
        const value = readHiddenNumber(bar.barValue);
        if (value === undefined) return false;
        // A mask hung by its left from the fill's end covers the bar while the fill is empty: a gate that opens below
        return mask.anchorPoint === "LEFT" ? value <= (bar.barMin ?? bar.barMax - 1) : value >= bar.barMax;
    });
}

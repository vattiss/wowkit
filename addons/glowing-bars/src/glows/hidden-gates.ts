// The gates of a rule set's glow (see HiddenRulesService): one for each of its conditions only the game decides in a fight,
// each a mask on the glow that the game moves by the hidden number (see glow-gate.utils). The glow shows where every gate
// is open. A texture takes 3 masks at most, so a rule set has 3 such conditions at most.
import { applyGateMask, createGlowGate, setGateThreshold, setGateValue, type ButtonGlow, type GlowGate } from "@wowkit/wow";

/** The most conditions only the game decides that a rule set can have: a mask each, and a texture takes 3. */
export const MAX_GATES = 3;

/** One gate of a glow: the number it opens at, its side, and the value it goes by. */
export interface GateSpec {
    threshold: number;
    /** It opens below the threshold, not at it or above. */
    isBelow: boolean;
    /** A plain number, or a secret one only the game compares. */
    value: number;
    /** The value is plain and lets the glow through: no gate is needed, one made before is opened. */
    isOpen: boolean;
}

/** The gates of each frame of the glows, by their conditions' order: made once, and kept, as the frames are. */
export type FrameGates = LuaMap<Frame, LuaMap<number, GlowGate>>;

/** Feeds one gate of a frame, made the first time it must shut; false when the frame cannot be kept dark. */
function applyGate(gates: LuaMap<number, GlowGate>, index: number, frame: Frame, spec: GateSpec): boolean {
    let gate = gates.get(index);
    if (gate === undefined && spec.isOpen) return true;
    gate ??= createGlowGate(frame, spec.threshold, spec.isBelow);
    if (gate === undefined) return false;
    gates.set(index, gate);
    if (gate.threshold !== spec.threshold) setGateThreshold(gate, spec.threshold);
    const isMasked = applyGateMask(gate, frame);
    const openValue = spec.isBelow ? spec.threshold - 1 : spec.threshold;
    setGateValue(gate, spec.isOpen ? openValue : spec.value);
    return isMasked || spec.isOpen;
}

/** Each lit frame of the glow gets its gates; false when one cannot be kept dark where it must: the glow then goes out. */
export function applyGates(frameGates: FrameGates, glow: ButtonGlow, specs: GateSpec[]): boolean {
    let isSafe = true;
    glow.applyToFrames((frame) => {
        const gates = frameGates.get(frame) ?? new LuaMap<number, GlowGate>();
        frameGates.set(frame, gates);
        specs.forEach((spec, index) => {
            if (!applyGate(gates, index, frame, spec)) isSafe = false;
        });
    });
    return isSafe;
}

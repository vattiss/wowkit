// Where the messages are on the screen, and how big: what the shared messages and the faded lines of a hidden value share.
import type { AddonSettings, AddonSettingsService } from "./settings.interface";

/** How the messages on the screen look, and where they are, by default. */
export const MESSAGE_LOOK = {
    messageSize: 100,
    messageTop: 180,
    messageX: 0,
    isMessageZoomInOn: true,
    isMessageZoomOutOn: true,
    isMessageFadePulseOn: false,
    isMessageSizePulseOn: false,
    messagePulseSpeed: 100,
    isOneLinePerType: false,
} as const;

/** The sliders of the messages: their range and default, which a saved value is kept in too. */
export const MESSAGE_SLIDERS = {
    messageSize: { min: 50, max: 200, step: 5, defaultValue: MESSAGE_LOOK.messageSize },
    messageTop: { min: 0, max: 1000, step: 10, defaultValue: MESSAGE_LOOK.messageTop },
    messageX: { min: -1000, max: 1000, step: 10, defaultValue: MESSAGE_LOOK.messageX },
    messagePulseSpeed: { min: 50, max: 200, step: 5, defaultValue: MESSAGE_LOOK.messagePulseSpeed },
} as const;

/** A value out of its slider's range is put back in it; one that is not a number (a shared profile's) is the default. */
export function repairMessageSliders(values: AddonSettings): void {
    for (const [key, slider] of Object.entries(MESSAGE_SLIDERS) as [
        keyof typeof MESSAGE_SLIDERS,
        (typeof MESSAGE_SLIDERS)[keyof typeof MESSAGE_SLIDERS],
    ][]) {
        const value = tonumber(values[key]);
        values[key] = value !== undefined ? math.min(math.max(value, slider.min), slider.max) : slider.defaultValue;
    }
}

/** The messages' size (1 the normal one), how far below the top of the screen, and how far right of its middle. */
export interface MessagePlace {
    scale: number;
    top: number;
    x: number;
}

export function readMessagePlace(settings: AddonSettingsService): MessagePlace {
    return { scale: settings.get("messageSize") / 100, top: settings.get("messageTop"), x: settings.get("messageX") };
}

// The window a frame of the options is in: its last parent under the screen (UIParent).

/** The window the frame is in, for a question over it (see DefaultsQuestion). */
export function findWindow(frame: Frame): Frame {
    let window = frame;
    let parent = frame.GetParent() as Frame | undefined;
    while (parent !== undefined && parent !== UIParent) {
        window = parent;
        parent = parent.GetParent() as Frame | undefined;
    }
    return window;
}

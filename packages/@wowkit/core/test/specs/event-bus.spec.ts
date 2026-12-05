import { EventBus } from "@wowkit/core";
import { beforeEach, describe, expect, it } from "@wowkit/test-kit";

const TEST_COUNTED = "test.counted";
const TEST_SILENT = "test.silent";

declare module "@wowkit/core/event-bus" {
    interface AppEvents {
        [TEST_COUNTED]: [count: number];
        [TEST_SILENT]: [];
    }
}

describe("the event bus", () => {
    let bus!: EventBus;
    let log!: string[];

    beforeEach(() => {
        bus = new EventBus();
        log = [];
    });

    it("gives the payload to everyone who listens", () => {
        bus.on(TEST_COUNTED, (count) => log.push(`a${count}`));
        bus.on(TEST_COUNTED, (count) => log.push(`b${count}`));
        bus.emit(TEST_COUNTED, 7);
        expect(log).toEqual(["a7", "b7"]);
    });

    it("calls the listeners in the order they started listening", () => {
        bus.on(TEST_SILENT, () => log.push("first"));
        bus.on(TEST_SILENT, () => log.push("second"));
        bus.emit(TEST_SILENT);
        expect(log).toEqual(["first", "second"]);
    });

    it("does nothing for an event nobody listens to", () => {
        bus.emit(TEST_SILENT);
        expect(log).toEqual([]);
    });

    it("keeps the events apart", () => {
        bus.on(TEST_COUNTED, () => log.push("counted"));
        bus.emit(TEST_SILENT);
        expect(log).toEqual([]);
    });

    it("lets a listener start listening while an event is delivered; the new one gets the next event", () => {
        bus.on(TEST_SILENT, () => {
            log.push("old");
            bus.on(TEST_SILENT, () => log.push("new"));
        });
        bus.emit(TEST_SILENT);
        expect(log).toEqual(["old"]);
        bus.emit(TEST_SILENT);
        expect(log).toEqual(["old", "old", "new"]);
    });
});

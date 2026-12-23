import { MS_PER_SECOND } from "@zoonk/utils/date";
import { type ListenerEvent } from "../../listening/listener";

/** The listener counts seconds of microphone input. Its earliest piece to arrive says when that count began. */
export function createMicClock() {
  let startedAt = Infinity;

  return {
    /** The same events with `at` on the page's clock, where `now` is when they arrived. */
    place({
      events,
      now,
      seconds,
    }: {
      events: readonly ListenerEvent[];
      now: number;
      seconds: number;
    }): ListenerEvent[] {
      startedAt = Math.min(startedAt, now - seconds * MS_PER_SECOND);
      return events.map((event) => ({ ...event, at: startedAt + event.at * MS_PER_SECOND }));
    },
  };
}

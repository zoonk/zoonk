import { describe, expect, it } from "vitest";
import {
  NO_REPLY_GAPS,
  type ReplyGapEvent,
  recordReplyGap,
  summarizeReplyGaps,
} from "./live-call-report";

function play(events: ReplyGapEvent[]) {
  return summarizeReplyGaps(
    events.reduce((gaps, event) => recordReplyGap(gaps, event), NO_REPLY_GAPS),
  );
}

/** The microphone hears the learner every 100 ms until `stoppedAt`. */
function turn(stoppedAt: number, ms = 2000): ReplyGapEvent[] {
  return Array.from({ length: ms / 100 + 1 }, (_, index) => ({
    at: stoppedAt - ms + index * 100,
    type: "voice",
  }));
}

describe(summarizeReplyGaps, () => {
  it("measures each reply from the learner going quiet to the character's next words", () => {
    expect(
      play([
        ...turn(5000),
        { at: 6400, type: "character" },
        { at: 6800, type: "character" },
        ...turn(12_000),
        { at: 16_000, type: "character" },
      ]),
    ).toStrictEqual({
      delegations: 0,
      reply_gap_max_ms: 4000,
      reply_gap_median_ms: 2700,
      slow_replies: 1,
      unanswered_turns: 0,
    });
  });

  it("leaves out a reply the app cued and counts turns nothing answered", () => {
    expect(
      play([
        ...turn(5000),
        { type: "cue" },
        { at: 6000, type: "character" },
        ...turn(12_000),
        ...turn(20_000),
      ]),
    ).toMatchObject({ reply_gap_max_ms: null, slow_replies: 0, unanswered_turns: 2 });
  });

  it("doesn't take words said over the learner for their answer", () => {
    expect(
      play([...turn(2000), { at: 2100, type: "character" }, { at: 2900, type: "character" }]),
    ).toMatchObject({ reply_gap_max_ms: 900, unanswered_turns: 0 });
  });

  it("keeps a short pause inside one turn", () => {
    expect(play([...turn(5000), ...turn(7000), { at: 8500, type: "character" }])).toMatchObject({
      reply_gap_max_ms: 1500,
      unanswered_turns: 0,
    });
  });
});

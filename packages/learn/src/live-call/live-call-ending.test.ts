import { describe, expect, it } from "vitest";
import { getCallEndingView, startCallEnding, stepCallEnding } from "./live-call-ending";
import { type CallEndingEvent } from "./live-call-ending-event";
import { type LiveCallTiming } from "./live-call-ending-state";

const TIMING: LiveCallTiming = {
  answerWaitMs: 8000,
  characterQuietMs: 1500,
  checkInMs: 25_000,
  goodbyeQuietMs: 3000,
  goodbyeRetryMs: 8000,
  quietGoodbyeMs: 50_000,
  quietHintMs: 12_000,
};

/** An exam's part keeps its whole time. */
const EXAM = { goodbyeMs: 8000, roundMs: null };
const ONE_MINUTE = { goodbyeMs: 8000, roundMs: 7000 };
const TWO_MINUTES = { goodbyeMs: 8000, roundMs: 22_000 };

const TICK_MS = 250;
const HANGOVER_MS = 1000;

function range(from: number, to: number, step: number) {
  return Array.from({ length: Math.ceil((to - from) / step) }, (_, index) => from + index * step);
}

/** The character's turn: it starts thinking half a second before it speaks from `from` to `to`. */
function characterSays(from: number, to: number): CallEndingEvent[] {
  return [
    { at: from - 500, type: "turnStarted" },
    ...range(from, to, 300).map((at): CallEndingEvent => ({ at, type: "characterSpoke" })),
    { at: to, type: "turnEnded" },
  ];
}

/** Microphone samples every 100 ms, still "speaking" for the platform's hangover. */
function noise(from: number, to: number): CallEndingEvent[] {
  return [
    ...range(from, to + HANGOVER_MS, 100).map((at): CallEndingEvent => ({
      at,
      speaking: true,
      type: "speech",
    })),
    { at: to + HANGOVER_MS, speaking: false, type: "speech" },
  ];
}

/** The learner's words come back 1.3 s after they stop, inside the character's next turn. */
function learnerSays(from: number, to: number): CallEndingEvent[] {
  return [...noise(from, to), { at: to + 1300, type: "learnerHeard" }];
}

function learnerTypes(from: number, to: number): CallEndingEvent[] {
  return range(from, to, 500).map((at) => ({ at, type: "typing" }));
}

/** The note reaches the model with what the learner says or sends next. */
function carriesNote(event: CallEndingEvent) {
  return event.type === "sent" || (event.type === "speech" && event.speaking);
}

function play({
  events,
  seconds = 165,
  talkSeconds,
  until,
  wrapUp = EXAM,
}: {
  events: CallEndingEvent[];
  seconds?: number;
  talkSeconds: number;
  until: number;
  wrapUp?: Parameters<typeof startCallEnding>[0]["wrapUp"];
}) {
  const start = startCallEnding({
    at: 0,
    hardStopAt: seconds * 1000,
    talkEndsAt: talkSeconds * 1000,
    timing: TIMING,
    wrapUp,
  });

  const ticks = range(TICK_MS, until + TICK_MS, TICK_MS).map((at): CallEndingEvent => ({
    at,
    type: "tick",
  }));

  const timeline = [...events.filter((event) => event.at <= until), ...ticks].toSorted(
    (first, second) => first.at - second.at,
  );

  const log = start.commands.map((command) => ({ at: 0, ...command }));
  let { state } = start;
  let noted = false;

  for (const event of timeline) {
    if (!noted && state.askedLastReply && carriesNote(event)) {
      noted = true;
      state = stepCallEnding(state, { at: event.at, type: "lastReplyNext" }).state;
    }

    const step = stepCallEnding(state, event);
    state = step.state;
    log.push(...step.commands.map((command) => ({ at: event.at, ...command })));
  }

  const sent = (cue: string) =>
    log.flatMap((entry) => (entry.type === "cue" && entry.cue === cue ? [entry.at] : []));

  const at = (type: string) => log.find((entry) => entry.type === type)?.at;

  return {
    checkIns: sent("checkIn"),
    goodbyes: sent("goodbye"),
    hangUp: log.find((entry) => entry.type === "hangUp"),
    lastReplyAt: at("lastReply"),
    openings: sent("opening"),
    said: log.flatMap((entry) =>
      entry.type === "say" ? [{ at: entry.at, text: entry.text }] : [],
    ),
    state,
    stoppedListeningAt: at("stopListening"),
  };
}

function leaves(at: number, lastWords: string | null): CallEndingEvent {
  return { at, goodbye: false, left: { lastWords }, snapshotAt: 8000, type: "checked" };
}

/** The same timelines and numbers as Apple's and Android's LiveCall tests. */
const GREETING = characterSays(1000, 3000);

/** Rounds from the greeting's end: 3 s to think, the answer, then the character for 5 s. */
function rounds(count: number, roundMs: number): CallEndingEvent[] {
  return range(3000, 3000 + count * roundMs, roundMs).flatMap((from) => [
    ...learnerSays(from + 3000, from + roundMs - 7000),
    ...characterSays(from + roundMs - 5000, from + roundMs),
  ]);
}

describe("the last question that fits", () => {
  it("answers with a goodbye when a 1-minute call's learner finishes at 45 s", () => {
    const { goodbyes, hangUp } = play({
      events: [...GREETING, ...learnerSays(25_000, 45_000), ...characterSays(46_500, 51_000)],
      talkSeconds: 60,
      until: 60_000,
      wrapUp: ONE_MINUTE,
    });

    expect(goodbyes).toHaveLength(0);
    expect(hangUp).toStrictEqual({ at: 54_000, reason: "time", type: "hangUp" });
  });

  it("asks nothing new in a 2-minute call's last 30 s, or in more when its rounds take longer", () => {
    const slow = play({
      events: [...GREETING, ...rounds(4, 24_000)],
      talkSeconds: 120,
      until: 130_000,
      wrapUp: TWO_MINUTES,
    });

    const quick = play({
      events: [...GREETING, ...rounds(10, 10_000)],
      talkSeconds: 120,
      until: 130_000,
      wrapUp: TWO_MINUTES,
    });

    // 120 s, less one of the call's rounds and 8 s for the goodbye.
    expect(slow.lastReplyAt).toBe(88_000);
    expect(slow.hangUp?.at).toBe(102_000);
    expect(quick.lastReplyAt).toBe(90_000);
    expect(quick.hangUp?.at).toBe(106_000);
  });

  it("still gives the question already asked its time", () => {
    const { goodbyes, lastReplyAt } = play({
      events: [...GREETING, ...characterSays(18_000, 22_000)],
      talkSeconds: 45,
      until: 46_000,
      wrapUp: TWO_MINUTES,
    });

    expect(lastReplyAt).toBe(15_000);
    expect(goodbyes).toStrictEqual([45_000]);
  });

  it("doesn't take a question for the goodbye when the note came after its words", () => {
    const { hangUp } = play({
      events: [
        ...GREETING,
        ...characterSays(18_000, 22_000),
        { at: 21_950, type: "lastReplyNext" },
      ],
      talkSeconds: 45,
      until: 44_000,
      wrapUp: TWO_MINUTES,
    });

    expect(hangUp).toBeUndefined();
  });

  it("lets an answer already given get its reply, and makes the next one the last", () => {
    const { lastReplyAt, state } = play({
      events: [...GREETING, ...learnerSays(6000, 13_800), ...characterSays(15_300, 20_000)],
      talkSeconds: 45,
      until: 30_000,
      wrapUp: TWO_MINUTES,
    });

    // Due at 15 s, between the learner's last word and the character's first.
    expect(lastReplyAt).toBe(15_300);
    expect(getCallEndingView(state, 30_000).sayingGoodbye).toBe(false);
  });

  it("says goodbye over a reply that is typed without end", () => {
    const { goodbyes } = play({
      events: [...GREETING, ...learnerTypes(7000, 53_000)],
      seconds: 55,
      talkSeconds: 10,
      until: 45_000,
    });

    expect(goodbyes).toStrictEqual([39_000]);
  });

  it("stops listening to an answer with no end, in time to say goodbye", () => {
    const { hangUp, stoppedListeningAt } = play({
      events: [...GREETING, ...learnerSays(9000, 39_000), ...characterSays(42_000, 47_000)],
      seconds: 55,
      talkSeconds: 10,
      until: 55_000,
    });

    expect(stoppedListeningAt).toBe(39_000);
    expect(hangUp).toStrictEqual({ at: 50_000, reason: "time", type: "hangUp" });
  });
});

describe("the call's ending at its talk time", () => {
  it("lets a learner who is talking finish, and hangs up once their answer said goodbye", () => {
    const { goodbyes, hangUp } = play({
      events: [...GREETING, ...learnerSays(8000, 16_000), ...characterSays(17_500, 19_000)],
      talkSeconds: 10,
      until: 25_000,
    });

    expect(goodbyes).toHaveLength(0);
    expect(hangUp).toStrictEqual({ at: 22_000, reason: "time", type: "hangUp" });
  });

  it("lets the character finish, then gives the learner 8 s to answer", () => {
    const { goodbyes } = play({
      events: [...GREETING, ...characterSays(9000, 12_000)],
      talkSeconds: 10,
      until: 21_000,
    });

    expect(goodbyes).toStrictEqual([20_000]);
  });

  it("waits for a reply being typed, whose answer is the goodbye", () => {
    const typed: CallEndingEvent[] = [
      ...GREETING,
      ...learnerTypes(9000, 12_000),
      { at: 12_500, type: "sent" },
    ];

    const answered = play({
      events: [...typed, ...characterSays(13_500, 15_000)],
      talkSeconds: 10,
      until: 20_000,
    });

    const unanswered = play({ events: typed, talkSeconds: 10, until: 21_000 });

    expect(answered.goodbyes).toHaveLength(0);
    expect(answered.hangUp?.at).toBe(18_000);
    expect(unanswered.goodbyes).toStrictEqual([20_500]);
  });

  it("says goodbye over a noisy room that never becomes words", () => {
    const { goodbyes } = play({
      events: [...GREETING, ...noise(4000, 60_000)],
      talkSeconds: 10,
      until: 27_000,
    });

    expect(goodbyes).toStrictEqual([26_000]);
  });

  it("sends the goodbye once more when nothing follows it, and never a third time", () => {
    const { goodbyes } = play({ events: GREETING, talkSeconds: 20, until: 60_000 });

    expect(goodbyes).toStrictEqual([20_000, 28_000]);
  });

  it("takes the answer to a learner who spoke over the goodbye as the goodbye", () => {
    const { goodbyes, hangUp } = play({
      events: [...GREETING, ...learnerSays(12_000, 13_000), ...characterSays(15_000, 17_000)],
      talkSeconds: 11,
      until: 30_000,
    });

    expect(goodbyes).toStrictEqual([11_000]);
    expect(hangUp).toStrictEqual({ at: 20_000, reason: "time", type: "hangUp" });
  });
});

describe("hanging up after the goodbye", () => {
  // The goodbye goes at 11 s, 8 s after the greeting.
  const goodbye = characterSays(12_000, 14_000);

  it("hangs up 3 s after the goodbye when nothing else happens", () => {
    const { hangUp } = play({ events: [...GREETING, ...goodbye], talkSeconds: 5, until: 30_000 });

    expect(hangUp).toStrictEqual({ at: 17_000, reason: "time", type: "hangUp" });
  });

  it("waits while the learner keeps talking or typing", () => {
    const { hangUp } = play({
      events: [
        ...GREETING,
        ...goodbye,
        ...learnerSays(14_500, 18_000),
        ...learnerTypes(20_500, 27_000),
      ],
      talkSeconds: 5,
      until: 40_000,
    });

    // The last keystroke came at 26.5 s.
    expect(hangUp?.at).toBe(29_500);
  });

  it("lets the character finish answering a learner who answered the goodbye", () => {
    const { hangUp } = play({
      events: [
        ...GREETING,
        ...goodbye,
        ...learnerSays(14_500, 15_000),
        ...characterSays(17_000, 21_000),
      ],
      talkSeconds: 5,
      until: 40_000,
    });

    expect(hangUp?.at).toBe(24_000);
  });

  it("lets a learner finish a long answer to the goodbye", () => {
    const { hangUp } = play({
      events: [
        ...GREETING,
        ...goodbye,
        ...learnerSays(14_500, 27_000),
        ...characterSays(28_500, 30_000),
      ],
      talkSeconds: 5,
      until: 40_000,
    });

    expect(hangUp?.at).toBe(33_000);
  });

  it("hangs up once 16 s pass without words, while the microphone hears a noisy room", () => {
    const { hangUp } = play({
      events: [...GREETING, ...goodbye, ...noise(14_100, 70_000)],
      talkSeconds: 5,
      until: 60_000,
    });

    // The goodbye's last words came at 13.8 s.
    expect(hangUp).toStrictEqual({ at: 29_800, reason: "time", type: "hangUp" });
  });

  it("hangs up at the hard stop whatever is happening", () => {
    const { hangUp } = play({
      events: [...GREETING, ...learnerSays(9000, 70_000)],
      seconds: 55,
      talkSeconds: 10,
      until: 70_000,
    });

    expect(hangUp).toStrictEqual({ at: 55_000, reason: "hardStop", type: "hangUp" });
  });
});

describe("what the objective check ends", () => {
  const exchange = [...GREETING, ...learnerSays(4000, 7000), ...characterSays(8500, 10_000)];

  it("answers with a goodbye once every goal is met", () => {
    const { goodbyes, hangUp } = play({
      events: [
        ...exchange,
        { allMet: true, at: 11_500, goodbye: false, snapshotAt: 10_000, type: "checked" },
        ...learnerSays(13_000, 15_000),
        ...characterSays(16_500, 18_000),
      ],
      talkSeconds: 120,
      until: 24_000,
    });

    expect(goodbyes).toHaveLength(0);
    expect(hangUp).toStrictEqual({ at: 21_000, reason: "done", type: "hangUp" });
  });

  it("hangs up without a cue when the learner and the character said goodbye", () => {
    const { goodbyes, hangUp } = play({
      events: [
        ...exchange,
        { allMet: false, at: 13_000, goodbye: true, snapshotAt: 10_000, type: "checked" },
      ],
      talkSeconds: 120,
      until: 20_000,
    });

    expect(goodbyes).toHaveLength(0);
    expect(hangUp).toStrictEqual({ at: 13_000, reason: "goodbye", type: "hangUp" });
  });

  it("drops a check's goodbye once the learner spoke after its transcript", () => {
    const { hangUp } = play({
      events: [
        ...exchange,
        ...learnerSays(12_000, 12_500),
        { at: 13_000, goodbye: true, snapshotAt: 10_000, type: "checked" },
      ],
      talkSeconds: 120,
      until: 20_000,
    });

    expect(hangUp).toBeUndefined();
  });

  it("skips the goodbye cue when both said goodbye after the talk time ran out", () => {
    const { goodbyes, hangUp } = play({
      events: [...exchange, { at: 13_000, goodbye: true, snapshotAt: 10_000, type: "checked" }],
      talkSeconds: 11,
      until: 25_000,
    });

    expect(goodbyes).toHaveLength(0);
    expect(hangUp).toStrictEqual({ at: 13_000, reason: "time", type: "hangUp" });
  });
});

describe("a character the server says is done with the call", () => {
  const exchange = [...GREETING, ...learnerSays(4000, 5000), ...characterSays(6000, 8000)];
  const LAST_WORDS = "Say that you're done, and hang up.";

  it("is gone at once when its last words were the end, though the person spoke since", () => {
    const { goodbyes, hangUp, said } = play({
      events: [...exchange, ...noise(9000, 12_000), leaves(9600, null)],
      talkSeconds: 120,
      until: 20_000,
    });

    expect({ goodbyes, said }).toStrictEqual({ goodbyes: [], said: [] });
    expect(hangUp).toStrictEqual({ at: 9600, reason: "left", type: "hangUp" });
  });

  it("says the server's last words without waiting for an answer, then hangs up over one", () => {
    const { goodbyes, hangUp, lastReplyAt, said } = play({
      events: [
        ...exchange,
        leaves(9000, LAST_WORDS),
        ...characterSays(10_500, 13_000),
        ...noise(13_200, 16_000),
      ],
      talkSeconds: 120,
      until: 20_000,
    });

    expect({ goodbyes, lastReplyAt }).toStrictEqual({ goodbyes: [], lastReplyAt: undefined });
    expect(said).toStrictEqual([{ at: 9000, text: LAST_WORDS }]);
    expect(hangUp).toMatchObject({ at: 14_500, reason: "left" });
  });

  it("leaves without its last words once it was asked for them twice", () => {
    const { hangUp, said } = play({
      events: [...exchange, leaves(9000, LAST_WORDS)],
      talkSeconds: 120,
      until: 40_000,
    });

    expect(said.map(({ at }) => at)).toStrictEqual([9000, 17_000]);
    expect(hangUp).toMatchObject({ at: 25_000, reason: "left" });
  });

  it("leaves in its own words when the talk time ran out first", () => {
    const { goodbyes, said } = play({
      events: [...exchange, leaves(12_000, LAST_WORDS)],
      talkSeconds: 10,
      until: 13_000,
    });

    expect(goodbyes).toHaveLength(0);
    expect(said).toHaveLength(1);
  });

  it("says goodbye once when it was already doing that", () => {
    const { hangUp, said } = play({
      events: [
        ...exchange,
        { at: 11_000, type: "lastReplyNext" },
        leaves(11_200, LAST_WORDS),
        ...characterSays(12_500, 14_000),
      ],
      talkSeconds: 10,
      until: 20_000,
    });

    expect(said).toHaveLength(0);
    expect(hangUp).toMatchObject({ reason: "time" });
  });
});

function quietPlay(events: CallEndingEvent[], until: number) {
  return play({ events: [...GREETING, ...events], talkSeconds: 120, until });
}

describe("a quiet learner", () => {
  it("is told to take their time at 12 s, checked on once at 25 s and told goodbye at 50 s", () => {
    const { checkIns, goodbyes, openings, state } = quietPlay(
      characterSays(29_000, 30_500),
      60_000,
    );

    expect(getCallEndingView(state, 14_900).quietHint).toBe(false);
    expect(getCallEndingView(state, 15_000).quietHint).toBe(true);
    expect(openings).toStrictEqual([0]);
    expect(checkIns).toStrictEqual([28_000]);
    expect(goodbyes).toStrictEqual([53_000]);
  });

  it("isn't checked on once the call is ending", () => {
    expect(play({ events: GREETING, talkSeconds: 20, until: 40_000 }).checkIns).toHaveLength(0);
  });

  it("isn't checked on while the character takes long to answer", () => {
    const slow: CallEndingEvent[] = [
      ...learnerSays(4000, 6000),
      { at: 7200, type: "turnStarted" },
      { at: 40_000, type: "characterSpoke" },
      { at: 41_000, type: "turnEnded" },
    ];

    expect(quietPlay(slow, 60_000).checkIns).toHaveLength(0);
  });

  it("starts the count again after a cough or a keystroke", () => {
    // The microphone goes quiet at 21.2 s.
    expect(quietPlay(noise(20_000, 20_200), 60_000).checkIns).toStrictEqual([46_250]);
    expect(quietPlay([{ at: 20_000, type: "typing" }], 60_000).checkIns).toStrictEqual([45_000]);
  });

  it("gets a check-in of its own after answering the first", () => {
    const { checkIns } = quietPlay(
      [
        ...characterSays(29_000, 30_500),
        ...learnerSays(33_000, 34_000),
        ...characterSays(35_500, 37_000),
      ],
      70_000,
    );

    expect(checkIns).toStrictEqual([28_000, 62_000]);
  });
});

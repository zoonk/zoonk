import { getString, isJsonObject } from "@zoonk/utils/json";
import { describe, expect, it } from "vitest";
import { createLiveCallWire } from "./live-call-wire";

type Step =
  | { at: number; does: "answer" | "instruct" | "lastReply" | "reply" | "say"; text: string }
  | { at: number; event: object };

const TICK_MS = 100;

const started = (id: string) => ({ response: { id }, type: "response.created" });

const wrote = (id: string, delta: string) => ({
  delta,
  response_id: id,
  type: "response.output_audio_transcript.delta",
});

const done = (id: string, status = "completed") => ({
  response: { id, status },
  type: "response.done",
});

const sound = (id: string, what: "cleared" | "started" | "stopped") => ({
  response_id: id,
  type: `output_audio_buffer.${what}`,
});

const speaks = (id: string, ms: number) => ({
  audio_start_ms: ms,
  item_id: id,
  type: "input_audio_buffer.speech_started",
});

const pauses = (id: string, ms: number) => ({
  audio_end_ms: ms,
  item_id: id,
  type: "input_audio_buffer.speech_stopped",
});

const said = (id: string, transcript: string) => ({
  item_id: id,
  transcript,
  type: "conversation.item.input_audio_transcription.completed",
});

function toSent(message: string): string {
  const parsed: unknown = JSON.parse(message);
  const item = isJsonObject(parsed) ? parsed.item : null;
  const [content] = isJsonObject(item) && Array.isArray(item.content) ? item.content : [];
  return getString(content, "text") ?? "answer";
}

function run(steps: Step[], until = 1000) {
  const wire = createLiveCallWire("gpt-realtime");
  const log: string[] = [];

  const keep = (at: number, { events, replies }: ReturnType<typeof wire.read>) => {
    for (const event of events) {
      const who = "speaker" in event ? ` ${event.speaker}` : "";
      const text = "text" in event ? `: ${event.text}` : "";
      const rest = "goesOn" in event && event.goesOn ? " (goes on)" : "";
      log.push(`${at} ${event.type}${who}${rest}${text}`);
    }

    log.push(...replies.map((reply) => `${at} sent ${toSent(reply)}`));
  };

  for (let at = 0; at <= until; at += TICK_MS) {
    for (const step of steps.filter((candidate) => candidate.at === at)) {
      if ("event" in step) {
        keep(at, wire.read(JSON.stringify(step.event), at));
      } else if (step.does === "answer") {
        keep(at, { events: [], replies: [wire.say(step.text, { isForLastLine: true })].flat() });
      } else if (step.does === "lastReply" || step.does === "reply") {
        keep(at, wire[step.does](step.text));
      } else {
        keep(at, { events: [], replies: [wire[step.does](step.text)].flat() });
      }
    }

    keep(at, wire.tick(at));
  }

  return log;
}

const speakOn = (does: "answer" | "say", at: number): Step[] => [
  { at: 0, event: speaks("a", 0) },
  { at: 100, event: pauses("a", 100) },
  { at: 200, event: started("r1") },
  { at, does, text: "Hasn't everybody sat on it?" },
  { at: 400, event: done("r1") },
];

/** One answer, all of it heard. */
const answers = (id: string, from: number, until: number): Step[] => [
  { at: from, event: started(id) },
  { at: from + 100, event: sound(id, "started") },
  { at: from + 100, event: done(id) },
  { at: until, event: sound(id, "stopped") },
];

const theySay = (id: string, from: number, until: number): Step[] => [
  { at: from, event: speaks(id, from) },
  { at: until, event: pauses(id, until) },
  { at: until + 100, event: said(id, "It comes on Friday.") },
];

describe("a GPT Realtime call", () => {
  it("hears a line whole once it's being answered, whichever comes first, and tells what was answered", () => {
    expect(
      run([
        { at: 0, event: speaks("a", 0) },
        { at: 100, event: pauses("a", 100) },
        { at: 200, event: started("r1") },
        { at: 200, event: wrote("r1", "Well, ") },
        { at: 300, event: sound("r1", "started") },
        { at: 400, event: said("a", "When do you need it?") },
        { at: 400, event: wrote("r1", "it's...") },
        { at: 500, event: done("r1") },
        { at: 700, event: sound("r1", "stopped") },
      ]),
    ).toStrictEqual([
      "200 turnStarted",
      "300 words character: Well, ",
      "400 words learner: When do you need it?",
      "400 lineOver: When do you need it?",
      "400 words character: it's...",
      "500 answered: Well, it's...",
      "700 turnEnded",
    ]);
  });

  it("waits through a pause in a sentence: an answer nobody heard was never there", () => {
    expect(
      run([
        { at: 0, event: speaks("a", 0) },
        { at: 100, event: pauses("a", 100) },
        { at: 200, event: started("r1") },
        { at: 200, event: wrote("r1", "Could do what?") },
        { at: 300, event: speaks("b", 300) },
        { at: 300, event: done("r1", "cancelled") },
        { at: 400, event: said("a", "So what I could do is") },
        { at: 500, event: pauses("b", 500) },
        { at: 600, event: started("r2") },
        { at: 700, event: said("b", "send you the one on display.") },
        { at: 800, event: sound("r2", "started") },
      ]),
    ).toStrictEqual([
      "200 turnStarted",
      "300 turnEnded",
      "400 words learner: So what I could do is",
      "600 turnStarted",
      "700 words learner: send you the one on display.",
      "800 lineOver: So what I could do is send you the one on display.",
    ]);
  });

  it.each([
    { heardFor: 400, line: "900 lineOver (goes on): this morning." },
    { heardFor: 700, line: "1200 lineOver: this morning." },
  ])("knows the rest of a sentence after $heardFor ms of an answer", ({ heardFor, line }) => {
    const again = 200 + heardFor;

    expect(
      run(
        [
          { at: 0, event: speaks("a", 0) },
          { at: 0, event: pauses("a", 0) },
          { at: 100, event: said("a", "I checked it") },
          { at: 100, event: started("r1") },
          { at: 200, event: sound("r1", "started") },
          { at: again, event: speaks("b", again) },
          { at: again, event: done("r1", "cancelled") },
          { at: again, event: sound("r1", "cleared") },
          { at: again + 100, event: pauses("b", again + 100) },
          { at: again + 200, event: said("b", "this morning.") },
          { at: again + 200, event: started("r2") },
          { at: again + 300, event: sound("r2", "started") },
        ],
        2000,
      ).filter((entry) => entry.includes("lineOver")),
    ).toStrictEqual(["200 lineOver: I checked it", line]);
  });

  it.each([
    { what: "a check-in or a call that's back", words: [] },
    {
      what: "a cough",
      words: [
        { at: 900, event: speaks("c", 900) },
        { at: 900, event: pauses("c", 900) },
        { at: 1000, event: said("c", " ") },
      ],
    },
  ])("takes what's said over the answer to $what for a line of its own", ({ words }) => {
    expect(
      run(
        [
          { at: 0, event: speaks("a", 0) },
          { at: 0, event: pauses("a", 0) },
          { at: 100, event: said("a", "When do you need it?") },
          { at: 100, event: started("r1") },
          { at: 200, event: sound("r1", "started") },
          { at: 300, event: done("r1") },
          { at: 800, event: sound("r1", "stopped") },
          ...words,
          { at: 1000, event: started("r2") },
          { at: 1100, event: sound("r2", "started") },
          { at: 1400, event: speaks("b", 1400) },
          { at: 1400, event: done("r2", "cancelled") },
          { at: 1400, event: sound("r2", "cleared") },
          { at: 1500, event: pauses("b", 1500) },
          { at: 1600, event: said("b", "Saturday works.") },
          { at: 1600, event: started("r3") },
          { at: 1700, event: sound("r3", "started") },
        ],
        2000,
      ).filter((entry) => entry.includes("lineOver")),
    ).toStrictEqual(["200 lineOver: When do you need it?", "1700 lineOver: Saturday works."]);
  });

  it("says what our rules hand it right behind its own words, and only then hears its next mood", () => {
    expect(
      run([
        { at: 0, event: started("r1") },
        { at: 100, event: sound("r1", "started") },
        { at: 200, does: "say", text: "By Saturday." },
        { at: 200, does: "instruct", text: "Listening" },
        { at: 300, event: done("r1") },
        { at: 400, event: started("r2") },
        { at: 500, event: sound("r1", "stopped") },
        { at: 500, event: sound("r2", "started") },
        { at: 600, event: done("r2") },
        { at: 800, event: sound("r2", "stopped") },
      ]),
    ).toStrictEqual([
      "0 turnStarted",
      "300 sent By Saturday.",
      "300 sent answer",
      "400 turnStarted",
      "600 sent Listening",
      "800 turnEnded",
    ]);
  });

  it("stops when somebody talks over it, and drops what it was about to say", () => {
    expect(
      run([
        { at: 0, event: started("r1") },
        { at: 0, event: wrote("r1", "Saturday. My mother's") },
        { at: 100, event: sound("r1", "started") },
        { at: 200, does: "answer", text: "She turns eighty." },
        { at: 300, event: speaks("a", 300) },
        { at: 300, event: sound("r1", "cleared") },
        { at: 400, event: done("r1", "cancelled") },
      ]),
    ).toStrictEqual([
      "0 turnStarted",
      "100 words character: Saturday. My mother's",
      "400 answered: Saturday. My mother's",
      "400 turnEnded",
    ]);
  });

  it.each([0, 100, 300])(
    "never talks over somebody who went on, %s ms ago: words for their last line are dropped, any others wait",
    (at) => {
      expect(run(speakOn("answer", at))).toStrictEqual(["200 turnStarted"]);

      expect(run(speakOn("say", at))).toStrictEqual([
        "200 turnStarted",
        "400 sent Hasn't everybody sat on it?",
        "400 sent answer",
      ]);
    },
  );

  it("takes a cough for nothing, and never waits for good for sound that doesn't come", () => {
    expect(
      run(
        [
          { at: 0, event: speaks("a", 0) },
          { at: 100, event: started("r1") },
          { at: 200, event: said("a", " ") },
          { at: 200, event: sound("r1", "started") },
          { at: 300, event: done("r1") },
          { at: 400, event: sound("r1", "stopped") },
          { at: 1000, does: "say", text: "Are you there?" },
          { at: 1100, does: "instruct", text: "Annoyed" },
        ],
        8000,
      ),
    ).toStrictEqual([
      "100 turnStarted",
      "400 turnEnded",
      "1000 sent Are you there?",
      "1000 sent answer",
      "6900 turnEnded",
      "6900 sent Annoyed",
    ]);
  });

  describe("whose time is over", () => {
    const BYE = "You have to go.";

    const ends = (steps: Step[], until: number) =>
      run(steps, until).filter((entry) => /lastReplyNext|sent/u.test(entry));

    it("says goodbye once its answer to them is whole, with what our rules add to it", () => {
      expect(
        ends(
          [
            ...theySay("a", 0, 1000),
            { at: 500, does: "lastReply", text: BYE },
            ...answers("r1", 1200, 2000),
            { at: 3500, does: "answer", text: "She turns eighty." },
            ...answers("r2", 3600, 6000),
          ],
          10_000,
        ),
      ).toStrictEqual([
        "3500 sent She turns eighty.",
        "3500 sent answer",
        "9000 lastReplyNext",
        "9000 sent You have to go.",
        "9000 sent answer",
      ]);
    });

    it("lets them answer what it was saying, and whatever they say after that", () => {
      expect(
        ends(
          [
            ...theySay("a", 0, 100),
            ...answers("r1", 200, 1000),
            { at: 500, does: "lastReply", text: BYE },
            ...theySay("b", 6000, 6500),
            ...answers("r2", 6700, 7000),
            ...theySay("c", 8000, 8500),
            ...answers("r3", 8700, 9000),
          ],
          13_000,
        ),
      ).toStrictEqual(["12000 lastReplyNext", "12000 sent You have to go.", "12000 sent answer"]);
    });

    const typed: Step[] = [
      { at: 0, does: "lastReply", text: BYE },
      { at: 100, does: "reply", text: "They typed: Saturday." },
      ...answers("r1", 200, 1000),
    ];

    it("answers what they typed first, and never says goodbye twice", () => {
      const reply = ["100 sent They typed: Saturday.", "100 sent answer"];

      expect(ends(typed, 5000)).toStrictEqual([
        ...reply,
        "4000 lastReplyNext",
        "4000 sent You have to go.",
        "4000 sent answer",
      ]);

      expect(
        ends(
          [
            ...typed,
            { at: 2000, does: "say", text: "Say you're done, and leave." },
            ...answers("r2", 2100, 3000),
          ],
          9000,
        ),
      ).toStrictEqual([...reply, "2000 sent Say you're done, and leave.", "2000 sent answer"]);
    });
  });
});

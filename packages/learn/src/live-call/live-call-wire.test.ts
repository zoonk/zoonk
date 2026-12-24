import { describe, expect, it } from "vitest";
import { type TranscriptTurn, addWords, toConversationTurns } from "./live-call-transcript";
import { createLiveCallWire } from "./live-call-wire";

/** Google's events for one exchange, as recorded on a call. */
const EXCHANGE = [
  { event_type: "interaction.connected" },
  { event_type: "interaction.status_update", status: "in_progress" },
  { event_type: "output.transcript.start", source: "user", transcript_id: "tr_1" },
  {
    event_type: "output.transcript.delta",
    text: "Is it still free?",
    transcript_id: "tr_1",
    transcription_type: "final",
  },
  { event_type: "output.transcript.stop", transcript_id: "tr_1" },
  { event_type: "output.audio.start", stream_id: "out_1" },
  { event_type: "output.transcript.start", source: "model", transcript_id: "tr_2" },
  {
    event_type: "output.transcript.delta",
    text: "Yes, it",
    transcript_id: "tr_2",
    transcription_type: "interim",
  },
  {
    event_type: "output.transcript.delta",
    text: "Yes, it is ",
    transcript_id: "tr_2",
    transcription_type: "final",
  },
  {
    event_type: "output.transcript.delta",
    text: "still available.",
    transcript_id: "tr_2",
    transcription_type: "final",
  },
  { event_type: "interaction.status_update", status: "idle" },
];

/** The learner's words are in, and the character's first ones aren't yet. */
const ANSWER_STARTS = 5;

/** What each side of a GPT-Live call does, at its time on the clock. */
type GptLiveStep = {
  at: number;
  lastReply?: string;
  message?: object;
  reply?: string;
  say?: string;
};

/** Runs a call on the clock, ticking as the session does, and lists what came out and when. */
function runGptLive({ steps, until }: { steps: GptLiveStep[]; until: number }) {
  const wire = createLiveCallWire("gpt-live");
  const log: string[] = [];
  const TICK_MS = 100;

  for (let at = 0; at <= until; at += TICK_MS) {
    for (const step of steps.filter((candidate) => candidate.at === at)) {
      if (step.say) {
        log.push(
          `${at} sent ${[wire.say(step.say)]
            .flat()
            .map((message) => toLine(message))
            .join(" ")}`,
        );
      }

      if (step.lastReply) {
        log.push(...toLines(at, wire.lastReply(step.lastReply)));
      }

      if (step.reply) {
        log.push(...toLines(at, wire.reply(step.reply)));
      }

      if (step.message) {
        log.push(...toLines(at, wire.read(JSON.stringify(step.message), at)));
      }
    }

    log.push(...toLines(at, wire.tick(at)));
  }

  return log;
}

function toLine(message: string) {
  const { content, delegation_id: lookup, event_id: id, type } = JSON.parse(message);
  return [type, id, lookup, content].filter(Boolean).join(" | ");
}

function toLines(
  at: number,
  { events, replies }: ReturnType<ReturnType<typeof createLiveCallWire>["tick"]>,
) {
  return [
    ...replies.map((reply) => `${at} sent ${toLine(reply)}`),
    ...events.map((event) =>
      event.type === "words" ? `${at} ${event.id}: ${event.text}` : `${at} ${event.type}`,
    ),
  ];
}

const character = (at: number, startMs: number, delta: string) => ({
  at,
  message: {
    delta,
    end_ms: startMs + 200,
    start_ms: startMs,
    type: "session.output_transcript.delta",
  },
});

const learner = (at: number, startMs: number, delta: string) => ({
  at,
  message: {
    delta,
    end_ms: startMs + 200,
    start_ms: startMs,
    type: "session.input_transcript.delta",
  },
});

const acknowledged = (at: number, id: string) => ({
  at,
  message: { client_event_id: id, start_ms: at, type: "session.commentary.appended" },
});

function toTexts(message = "{}") {
  const { content } = JSON.parse(message) as { content: { text: string }[] };
  return content.map((part) => part.text);
}

function speaks(source: "model" | "user") {
  return JSON.stringify({ event_type: "output.transcript.start", source, transcript_id: source });
}

describe("the Gemini Live wire", () => {
  it("reads who spoke, what they said and when the turn is over, one event a message or many", () => {
    const many = JSON.stringify({ events: EXCHANGE });
    const { events } = createLiveCallWire("gemini-live").read(many, 0);
    const wire = createLiveCallWire("gemini-live");
    const one = EXCHANGE.flatMap((event) => wire.read(JSON.stringify(event), 0).events);

    expect(events).toStrictEqual([
      { type: "connected" },
      { type: "turnStarted" },
      { id: "tr_1", order: 0, speaker: "learner", text: "Is it still free?", type: "words" },
      { id: "tr_2", order: 1, speaker: "character", text: "Yes, it is ", type: "words" },
      { id: "tr_2", order: 1, speaker: "character", text: "still available.", type: "words" },
      { type: "turnEnded" },
    ]);

    expect(one).toStrictEqual(events);
  });

  it("keeps an answer whole when its first words come before the learner's, even all at once", () => {
    const starts = { event_type: "output.transcript.start" };
    const says = { event_type: "output.transcript.delta", transcription_type: "final" };

    // The order recorded on a call.
    const events = [
      { ...starts, source: "user", transcript_id: "tr_7" },
      { ...starts, source: "model", transcript_id: "tr_8" },
      { ...says, text: "The rent is ", transcript_id: "tr_8" },
      { ...says, text: "How much is the rent?", transcript_id: "tr_7" },
      { ...says, text: "two thousand four", transcript_id: "tr_8" },
    ];

    const turns = createLiveCallWire("gemini-live")
      .read(JSON.stringify({ events }), 0)
      .events.filter((event) => event.type === "words")
      .reduce<TranscriptTurn[]>((said, words) => addWords(said, words), []);

    expect(toConversationTurns(turns)).toStrictEqual([
      { speaker: "learner", text: "How much is the rent?" },
      { speaker: "character", text: "The rent is two thousand four" },
    ]);
  });

  it("holds the last-reply note until the learner speaks, so the character answers them with it", () => {
    const wire = createLiveCallWire("gemini-live");
    wire.read(speaks("model"), 0);

    expect(wire.lastReply("Say goodbye next.")).toStrictEqual({ events: [], replies: [] });
    expect(wire.read(speaks("model"), 1000).replies).toHaveLength(0);
    // An exchange that came whole was answered without the note.
    expect(wire.read(JSON.stringify({ events: EXCHANGE }), 2000).replies).toHaveLength(0);

    const heard = wire.read(speaks("user"), 5000);

    expect(heard.events).toStrictEqual([{ type: "lastReplyNext" }]);
    expect(toTexts(heard.replies[0])).toStrictEqual(["Say goodbye next."]);
    expect(wire.read(speaks("user"), 9000).replies).toHaveLength(0);
  });

  it("sends the last-reply note at once to a learner mid-answer, but not once they were answered", () => {
    const answering = createLiveCallWire("gemini-live");
    answering.read(speaks("user"), 0);

    expect(answering.lastReply("Say goodbye next.").replies).toHaveLength(1);

    const answered = createLiveCallWire("gemini-live");
    answered.read(JSON.stringify({ events: EXCHANGE.slice(0, ANSWER_STARTS) }), 0);

    expect(answered.lastReply("Say goodbye next.").replies).toHaveLength(0);
  });

  it("sends the last-reply note with a typed reply, and never with a cue", () => {
    const wire = createLiveCallWire("gemini-live");
    wire.lastReply("Say goodbye next.");

    const cue = [wire.say("Are they there?", { isForLastLine: false })].flat();

    expect(cue.map((message) => toTexts(message))).toStrictEqual([["Are they there?"]]);

    const { events, replies } = wire.reply("They typed: hello");

    expect(events).toStrictEqual([{ type: "lastReplyNext" }]);

    expect(replies.map((message) => toTexts(message))).toStrictEqual([
      ["Say goodbye next.", "They typed: hello"],
    ]);
  });
});

describe("the GPT-Live wire", () => {
  it("ends the character's turn once its words stopped for two seconds", () => {
    expect(
      runGptLive({
        steps: [
          { at: 0, message: { session: { id: "live_1" }, type: "session.started" } },
          character(1000, 800, "Hi!"),
          character(1300, 1100, " How are you?"),
          { at: 9000, message: { reason: "client", type: "session.closed" } },
        ],
        until: 9000,
      }),
    ).toStrictEqual([
      "0 connected",
      "1000 turnStarted",
      "1000 character-0: Hi!",
      "1300 character-0:  How are you?",
      "3300 turnEnded",
      "9000 closed",
    ]);
  });

  it("keeps the turn open for the learner's words that come back after the answer began", () => {
    expect(
      runGptLive({
        steps: [
          character(500, 500, "Hello."),
          learner(5500, 4200, "Is it"),
          character(6100, 6000, "It is."),
          learner(7700, 5900, " free?"),
        ],
        until: 12_000,
      }).filter((line) => line.endsWith("turnEnded")),
    ).toStrictEqual(["2500 turnEnded", "9700 turnEnded"]);
  });

  it("doesn't let the learner's next words hold the character's turn", () => {
    expect(
      runGptLive({
        steps: [
          character(1000, 1000, "Yes?"),
          learner(2500, 1900, "I"),
          learner(2900, 2300, " am"),
        ],
        until: 6000,
      }).filter((line) => line.endsWith("turnEnded")),
    ).toStrictEqual(["3000 turnEnded"]);
  });

  it("holds the last-reply note while the character speaks, a reply typed over it included", () => {
    const speaking = [character(1000, 800, "Do you cook?"), { at: 1500, lastReply: "Last one." }];
    const sent = "sent session.instructions.append | Last one.";

    expect(runGptLive({ steps: speaking, until: 5000 }).slice(2)).toStrictEqual([
      `3000 ${sent}`,
      "3000 turnEnded",
      "3000 lastReplyNext",
    ]);

    expect(
      runGptLive({
        steps: [...speaking, { at: 2000, reply: "They typed: yes" }],
        until: 5000,
      }).slice(2),
    ).toStrictEqual([
      "2000 sent session.commentary.append | They typed: yes",
      `3000 ${sent}`,
      "3000 turnEnded",
      "3000 lastReplyNext",
    ]);
  });

  it("starts a new stretch after a pause, whose words come without a space", () => {
    expect(
      runGptLive({
        steps: [
          learner(1000, 0, "I will"),
          learner(1300, 300, " stay"),
          learner(3000, 1500, "for two years"),
        ],
        until: 3000,
      }),
    ).toStrictEqual([
      "1000 learner-0: I will",
      "1300 learner-0:  stay",
      "3000 learner-1: for two years",
    ]);
  });

  it("asks for the opening once more when it was heard and never said, then lets the call go on", () => {
    expect(
      runGptLive({
        steps: [
          { at: 0, say: "Greet the caller." },
          acknowledged(1000, "opening-1"),
          acknowledged(7000, "opening-2"),
        ],
        until: 20_000,
      }),
    ).toStrictEqual([
      "0 sent session.commentary.append | opening-1 | Greet the caller.",
      "6000 sent session.commentary.append | opening-2 | Greet the caller.",
      "12000 turnEnded",
    ]);
  });

  it("drops the opening once the learner speaks or writes first, so the character doesn't greet over them", () => {
    const opening = [{ at: 0, say: "Greet the caller." }, acknowledged(100, "opening-1")];

    expect(
      runGptLive({ steps: [...opening, learner(5000, 3500, "Hello?")], until: 12_000 }).slice(1),
    ).toStrictEqual(["5000 learner-0: Hello?", "10000 turnEnded"]);

    expect(
      runGptLive({
        steps: [...opening, { at: 200, say: "They typed: hello" }],
        until: 12_000,
      }).slice(1),
    ).toStrictEqual(["200 sent session.commentary.append | They typed: hello", "5200 turnEnded"]);
  });

  it("ends one turn, with the answer in it, when the character answers a learner who went first", () => {
    expect(
      runGptLive({
        steps: [
          { at: 0, say: "Greet the caller." },
          { at: 200, say: "They typed: hello" },
          character(1500, 1300, "Hi!"),
        ],
        until: 12_000,
      }).slice(2),
    ).toStrictEqual(["1500 turnStarted", "1500 character-0: Hi!", "3500 turnEnded"]);
  });

  it("never asks again once the character spoke", () => {
    expect(
      runGptLive({
        steps: [
          { at: 0, say: "Greet the caller." },
          character(800, 700, "Hi!"),
          acknowledged(1000, "opening-1"),
          { at: 5000, say: "Ask whether they're still there." },
          acknowledged(5500, ""),
        ],
        until: 15_000,
      }),
    ).toStrictEqual([
      "0 sent session.commentary.append | opening-1 | Greet the caller.",
      "800 turnStarted",
      "800 character-0: Hi!",
      "2800 turnEnded",
      "5000 sent session.commentary.append | Ask whether they're still there.",
    ]);
  });

  it("answers a lookup by itself, so the character doesn't wait in silence", () => {
    expect(
      runGptLive({
        steps: [
          { at: 0, message: { delegation: { id: "item_1" }, type: "session.delegation.created" } },
        ],
        until: 0,
      }),
    ).toStrictEqual([
      "0 sent session.thinking.append | item_1 | Nothing to look up: answer from your role and your notes.",
    ]);
  });

  it.each(["gemini-live", "gpt-live"] as const)(
    "ignores what it doesn't know from %s",
    (protocol) => {
      expect(createLiveCallWire(protocol).read(JSON.stringify({ type: "new" }), 0)).toStrictEqual({
        events: [],
        replies: [],
      });
    },
  );
});

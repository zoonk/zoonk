import { describe, expect, it } from "vitest";
import { createLiveCallEventReader } from "./live-call-events";
import { type TranscriptTurn, addTypedReply, addWords } from "./live-call-transcript";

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

function readTurns(messages: string[], before: TranscriptTurn[] = []) {
  const read = createLiveCallEventReader();

  return messages
    .flatMap((message) => read(message))
    .reduce((turns, event) => (event.type === "words" ? addWords(turns, event) : turns), before);
}

describe(createLiveCallEventReader, () => {
  it("reads who spoke, what they said and when the turn is over, one event a message or many", () => {
    const events = createLiveCallEventReader()(JSON.stringify({ events: EXCHANGE }));

    expect(events.map((event) => event.type)).toStrictEqual([
      "connected",
      "turnStarted",
      "words",
      "words",
      "words",
      "turnEnded",
    ]);

    expect(readTurns(EXCHANGE.map((event) => JSON.stringify(event)))).toMatchObject([
      { speaker: "learner", text: "Is it still free?" },
      { speaker: "character", text: "Yes, it is still available." },
    ]);
  });
});

describe(addWords, () => {
  it("keeps a typed reply apart from what the learner says next, and joins two sentences with a space", () => {
    const typed = addTypedReply([], "Hello?");
    const first = addWords(typed, { id: "tr_1", speaker: "learner", text: "Are you there?" });

    expect(addWords(first, { id: "tr_2", speaker: "learner", text: "I can wait." })).toMatchObject([
      { speaker: "learner", text: "Hello?" },
      { speaker: "learner", text: "Are you there? I can wait." },
    ]);
  });
});

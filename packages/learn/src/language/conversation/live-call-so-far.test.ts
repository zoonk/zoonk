import { describe, expect, it } from "vitest";
import {
  type CallSoFar,
  carryCallSoFar,
  startCallOver,
  toCallCompletion,
} from "./live-call-so-far";
import { type TranscriptTurn, addTypedReply, addWords } from "./live-call-transcript";

const FIRST_CONNECTION: TranscriptTurn[] = [
  { speaker: "character", startMs: null, text: "Hi, this is Sarah.", transcriptId: "tr_0" },
  { speaker: "learner", startMs: null, text: "Is the flat free?", transcriptId: "tr_1" },
];

const NOTHING_YET: CallSoFar = {
  connectionId: null,
  examCuesSent: 0,
  metLabels: [],
  spokenMs: 0,
  turns: [],
};

function carryFirstConnection() {
  return carryCallSoFar({
    before: NOTHING_YET,
    connectionId: "first",
    examCuesSent: 1,
    live: true,
    metLabels: ["Ask about the rent"],
    spokenMs: 400,
    turns: FIRST_CONNECTION,
  });
}

function carryReconnect({ connectionId, live }: { connectionId: string | null; live: boolean }) {
  const before = carryFirstConnection();

  return carryCallSoFar({
    before,
    connectionId,
    examCuesSent: before.examCuesSent,
    live,
    metLabels: before.metLabels,
    spokenMs: 0,
    turns: before.turns,
  });
}

describe(carryCallSoFar, () => {
  it("keeps a call that went live, with the connection completion names", () => {
    expect(carryFirstConnection()).toStrictEqual({
      connectionId: "first",
      examCuesSent: 1,
      metLabels: ["Ask about the rent"],
      spokenMs: 400,
      turns: [
        { speaker: "character", startMs: null, text: "Hi, this is Sarah.", transcriptId: null },
        { speaker: "learner", startMs: null, text: "Is the flat free?", transcriptId: null },
      ],
    });
  });

  it("starts over when no connection went live, even one it reserved, dropping replies typed while it rang", () => {
    const before = { ...NOTHING_YET, metLabels: ["Ask about the rent"] };

    expect(
      carryCallSoFar({
        before,
        connectionId: "never-live",
        examCuesSent: 0,
        live: false,
        metLabels: before.metLabels,
        spokenMs: 0,
        turns: addTypedReply([], "Hello?"),
      }),
    ).toStrictEqual(before);
  });

  it("names a reconnect's own reservation once it has one, live or not, since completion takes the latest", () => {
    expect(carryReconnect({ connectionId: "reconnect", live: false })).toMatchObject({
      connectionId: "reconnect",
    });

    expect(carryReconnect({ connectionId: null, live: false })).toMatchObject({
      connectionId: "first",
    });
  });
});

describe(toCallCompletion, () => {
  it("rounds the whole call's speech once: two 400 ms replies a drop apart make a second", () => {
    const before = carryFirstConnection();

    const turns = addWords(before.turns, {
      id: "tr_0",
      speaker: "learner",
      startMs: null,
      text: "And the rent?",
    });

    const callSoFar = carryCallSoFar({
      ...before,
      before,
      connectionId: "second",
      live: true,
      spokenMs: 400,
      turns,
    });

    expect(toCallCompletion(callSoFar)).toStrictEqual({
      connectionId: "second",
      spokenSeconds: 1,
      turns: [
        { speaker: "character", text: "Hi, this is Sarah." },
        { speaker: "learner", text: "Is the flat free?" },
        { speaker: "learner", text: "And the rent?" },
      ],
    });
  });
});

describe(startCallOver, () => {
  it("drops the call so far and its connection but keeps the goals already met", () => {
    expect(startCallOver(carryFirstConnection())).toStrictEqual({
      ...NOTHING_YET,
      metLabels: ["Ask about the rent"],
    });
  });
});

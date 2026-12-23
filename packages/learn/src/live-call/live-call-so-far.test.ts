import { describe, expect, it } from "vitest";
import { NO_CALL_YET, carryCallSoFar, toCallSummary } from "./live-call-so-far";
import { type TranscriptTurn, addTypedReply, addWords } from "./live-call-transcript";

const FIRST_CONNECTION: TranscriptTurn[] = [
  { speaker: "character", startMs: null, text: "Hi, this is Sarah.", transcriptId: "tr_0" },
  { speaker: "learner", startMs: null, text: "Is the flat free?", transcriptId: "tr_1" },
];

function carryFirstConnection() {
  return carryCallSoFar({
    before: NO_CALL_YET,
    connectionId: "first",
    cuesSent: 1,
    live: true,
    spokenMs: 400,
    turns: FIRST_CONNECTION,
  });
}

function carryReconnect({ connectionId, live }: { connectionId: string | null; live: boolean }) {
  const before = carryFirstConnection();

  return carryCallSoFar({
    before,
    connectionId,
    cuesSent: before.cuesSent,
    live,
    spokenMs: 0,
    turns: before.turns,
  });
}

describe(carryCallSoFar, () => {
  it("keeps a call that went live, with the connection completion names", () => {
    expect(carryFirstConnection()).toStrictEqual({
      connectionId: "first",
      cuesSent: 1,
      spokenMs: 400,
      turns: [
        { speaker: "character", startMs: null, text: "Hi, this is Sarah.", transcriptId: null },
        { speaker: "learner", startMs: null, text: "Is the flat free?", transcriptId: null },
      ],
    });
  });

  it("starts over when no connection went live, even one it reserved, dropping replies typed while it rang", () => {
    expect(
      carryCallSoFar({
        before: NO_CALL_YET,
        connectionId: "never-live",
        cuesSent: 0,
        live: false,
        spokenMs: 0,
        turns: addTypedReply([], "Hello?"),
      }),
    ).toStrictEqual(NO_CALL_YET);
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

describe(toCallSummary, () => {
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

    expect(toCallSummary(callSoFar)).toStrictEqual({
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

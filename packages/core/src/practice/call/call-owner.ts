import "server-only";
import { formatPracticeTranscript } from "@zoonk/ai/tasks/practice/practice-transcript";
import {
  CHECK_IN_NOTE,
  TIME_IS_UP_NOTE,
  TYPED_REPLY_NOTE,
  getBackNote,
  getCallInstructions,
  getOpeningNote,
} from "@zoonk/ai/tasks/practice/speak-on-call";
import { type LiveCallOwner, type OwnedCall } from "../../live-calls/live-call-owner";
import { GOODBYE_MS, getLiveCallTiming } from "../../live-calls/live-call-timing";
import { type OwnScope, ownDb } from "../../teams/access/own-db";
import { type OpenRun, lastState, playRun, readRun } from "../practice-run";
import { CALL_MINUTES } from "./call-minutes";

const TIMING = getLiveCallTiming({ checkInMs: 25_000, goodbyeMs: 60_000, hintMs: 12_000 });

function getOpening({ lines, page }: OpenRun): string {
  const said = lines.filter(({ isDropped }) => !isDropped);
  const { mood } = lastState(playRun({ lines, page })).turn;

  return said.length > 1
    ? getBackNote({ mood, said: formatPracticeTranscript(said) })
    : getOpeningNote({ mood, words: page.scene.opening });
}

function toOwnedCall(open: OpenRun, { organizationId }: OwnScope): OwnedCall {
  const { page, run } = open;
  const { person, story, wants } = page.scene;
  const opening = getOpening(open);

  return {
    afterItsTime: "ends",
    beforeStart: async () => null,
    getScript: async () => ({
      cues: {
        checkIn: CHECK_IN_NOTE,
        goodbye: TIME_IS_UP_NOTE,
        lastReply: TIME_IS_UP_NOTE,
        opening,
        typedReply: TYPED_REPLY_NOTE,
      },
      timing: TIMING,
      // Every minute of it is paid for, so only the end of its time ends it.
      wrapUp: { goodbyeMs: GOODBYE_MS, roundMs: null },
    }),
    isOpen: run.endedAt === null,
    minutes: CALL_MINUTES,
    // Set aside when the practice started, so nothing the company turns off meanwhile cuts the call.
    money: { holdId: run.holdId, payerId: run.holdId && organizationId },
    prepareBrief: async () => () => ({
      instructions: getCallInstructions({
        language: page.language,
        speaker: { person, story, wants },
      }),
      opening,
      pace: "conversation",
      speaker: person.gender,
      spoken: { language: page.language, region: null },
    }),
    refuse: () => null,
    subject: {},
  };
}

/** `scope` comes from `readCallPerson`, which checked that they work there. */
export function getPracticeCallOwner(runId: string, scope: OwnScope): LiveCallOwner {
  return {
    id: runId,
    load: async (transaction) => {
      const db = ownDb(transaction, scope);
      const run = await db.query.practiceRuns.findFirst({ where: { channel: "phone", id: runId } });
      return run ? toOwnedCall(await readRun(db, runId), scope) : null;
    },
    onLive: () => Promise.resolve(),
    purpose: "practice",
  };
}

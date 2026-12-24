import "server-only";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { connectLiveCall } from "../../live-calls/connect-live-call";
import { leaveLiveCall } from "../../live-calls/leave-live-call";
import { type LiveCallRefusal } from "../../live-calls/live-call-contract";
import {
  type LiveCallSdpInput,
  type LiveCallSetup,
} from "../../live-calls/live-call-setup-contract";
import {
  type RedeemLiveCallSdpResult,
  redeemLiveCallSdp,
} from "../../live-calls/redeem-live-call-sdp";
import { type OwnScope } from "../../teams/access/own-db";
import { type TeamsAnswer } from "../../teams/access/teams-answer";
import { runOwn } from "../_utils/run-own";
import { getPracticeCallOwner } from "./call-owner";
import { readCallPerson } from "./open-call";

type Call = { company: string; runId: string };

/** What the call takes comes from the practice's own money, so nobody's plan is asked. */
function toViewer({ userId }: OwnScope) {
  return { isGuest: false, tier: "free", userId } as const;
}

function findPerson({ company, runId }: Call): Promise<TeamsAnswer<OwnScope>> {
  return runOwn({ capability: readCallPerson, company, sent: { runId } });
}

export type ConnectedPracticeCall =
  | Exclude<LiveCallRefusal, { status: "retryable" }>
  | { status: "failed" }
  | { setup: Omit<LiveCallSetup, "sessionUrl">; status: "ready" };

/** Reserves one connection of the call a practice is, the first or one after a drop. */
export async function connectPracticeCall({
  takeover,
  ...call
}: Call & { takeover: boolean }): Promise<ConnectedPracticeCall> {
  const person = await findPerson(call);

  if (person.status !== "ready") {
    return { status: "notFound" };
  }

  const { organizationId, userId } = person.data;

  const connected = await connectLiveCall({
    owner: getPracticeCallOwner(call.runId, person.data),
    scheduleDeadline: ({ connectionId, deadlineAt }) =>
      oweFollowUps({
        followUps: [
          {
            input: {
              connectionId,
              deadlineAt: deadlineAt.toISOString(),
              job: "endCall",
              organizationId,
            },
            kind: "teams",
          },
        ],
        userId,
      }),
    takeover,
    viewer: toViewer(person.data),
  });

  return connected.status === "retryable" ? { status: "failed" } : connected;
}

/** Answers the browser's offer with the voice, as the person this run is about. */
export async function redeemPracticeCallSdp({
  connectionId,
  input,
  ...call
}: Call & { connectionId: string; input: LiveCallSdpInput }): Promise<RedeemLiveCallSdpResult> {
  const person = await findPerson(call);

  if (person.status !== "ready") {
    return { status: "notFound" };
  }

  return redeemLiveCallSdp({
    connectionId,
    input,
    owner: getPracticeCallOwner(call.runId, person.data),
    viewer: toViewer(person.data),
  });
}

/** The browser left the call, which settles what it cost. */
export async function leavePracticeCall({
  connectionId,
  ...call
}: Call & { connectionId: string }): Promise<{ status: "ended" | "notFound" }> {
  const person = await findPerson(call);

  return person.status === "ready"
    ? leaveLiveCall({ connectionId, ownerId: call.runId, userId: person.data.userId })
    : { status: "notFound" };
}

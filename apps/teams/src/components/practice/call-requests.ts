import {
  type ConnectedCall,
  connectedCallSchema,
  getCallAddress,
  heardLineSchema,
  openedDoorSchema,
} from "@/lib/practice-call-contract";
import { type LineAnswer } from "@zoonk/learn/live-call/use-line-answers";
import { safeAsync } from "@zoonk/utils/error";
import { type z } from "zod";

type Call = { company: string; runId: string };

const CALLS = "/api/practice/calls";

/** Null when our server refused it. */
async function post<Schema extends z.ZodType>(
  path: string,
  { body, schema }: { body: object; schema: Schema },
): Promise<z.output<Schema> | null> {
  const response = await fetch(path, {
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
    method: "POST",
  });

  return response.ok ? schema.parse(await response.json()) : null;
}

export async function connectCall(call: Call): Promise<ConnectedCall> {
  const connected = await post(CALLS, { body: call, schema: connectedCallSchema });
  return connected ?? { status: "failed" };
}

export async function leaveCall(call: Call & { connectionId: string }): Promise<boolean> {
  const response = await fetch(getCallAddress(call), { method: "DELETE" });
  return response.ok;
}

/**
 * Sends one line and brings back what the other person does with it. When our rules open a door, a second
 * request brings what they go on with, from the words they started by themselves.
 */
export async function sendCallLine({
  answered,
  connectionId,
  goesOn,
  line,
  onGoals,
  started,
  ...call
}: Call & {
  answered: string;
  connectionId: string;
  goesOn: boolean;
  line: string;
  onGoals: (goalsDone: boolean[]) => void;
  started: Promise<string>;
}): Promise<LineAnswer | null> {
  const requestId = crypto.randomUUID();
  const path = `${CALLS}/${connectionId}`;

  const heard = await post(`${path}/line`, {
    body: { ...call, answered, goesOn, requestId, text: line },
    schema: heardLineSchema,
  });

  if (!heard) {
    return null;
  }

  const { goalsDone, isDanger, leaves, note, opensDoor } = heard;

  if (isDanger) {
    return { endsNow: true, goOn: null, leaves: true, note };
  }

  onGoals(goalsDone);

  const { data: door } = opensDoor
    ? await safeAsync(async () =>
        post(`${path}/door`, {
          body: { ...call, requestId, started: await started },
          schema: openedDoorSchema,
        }),
      )
    : { data: null };

  // Without those words they say what they can by themselves, and leave all the same.
  return { endsNow: false, goOn: door?.note ?? null, leaves, note };
}

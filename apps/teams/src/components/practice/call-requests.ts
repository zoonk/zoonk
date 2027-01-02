import {
  type ConnectedCall,
  connectedCallSchema,
  getCallAddress,
  heardLineSchema,
} from "@/lib/practice-call-contract";
import { type PracticeMood } from "@zoonk/core/practice/practice-person";
import { type HeardLine, type LineAnswer } from "@zoonk/learn/live-call/use-line-answers";

type Call = { company: string; runId: string };

const CALLS = "/api/practice/calls";

function send(path: string, body: object): Promise<Response> {
  return fetch(path, {
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
    method: "POST",
  });
}

export async function connectCall(call: Call): Promise<ConnectedCall> {
  const response = await send(CALLS, call);
  return response.ok ? connectedCallSchema.parse(await response.json()) : { status: "failed" };
}

export async function leaveCall(call: Call & { connectionId: string }): Promise<boolean> {
  const response = await fetch(getCallAddress(call), { method: "DELETE" });
  return response.ok;
}

async function readAnswer(
  response: Response,
  onMood: (mood: PracticeMood) => void,
): Promise<LineAnswer | null> {
  const heard = heardLineSchema.nullable().parse(await response.json());

  if (!heard) {
    return null;
  }

  const { goOn, isDanger, leaves, mood, note } = heard;

  if (isDanger) {
    return { endsNow: true, goOn: null, leaves: true, note };
  }

  onMood(mood);
  return { endsNow: false, goOn, leaves, note };
}

/** Our server answers at once that it has the line, and the rest comes once our rules heard it. */
export async function sendCallLine({
  answered,
  connectionId,
  goesOn,
  line,
  onMood,
  ...call
}: Call & {
  answered: string;
  connectionId: string;
  goesOn: boolean;
  line: string;
  onMood: (mood: PracticeMood) => void;
}): Promise<HeardLine | null> {
  const requestId = crypto.randomUUID();

  const response = await send(`${CALLS}/${connectionId}/line`, {
    ...call,
    answered,
    goesOn,
    requestId,
    text: line,
  });

  return response.ok ? { answer: readAnswer(response, onMood) } : null;
}

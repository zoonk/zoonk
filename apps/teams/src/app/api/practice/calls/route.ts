import {
  type ConnectedCall,
  connectedCallSchema,
  getCallAddress,
} from "@/lib/practice-call-contract";
import { answerCall } from "@/lib/practice-call-request";
import {
  type ConnectedPracticeCall,
  connectPracticeCall,
} from "@zoonk/core/practice/call/connect-call";
import { wakeMarker } from "@zoonk/core/practice/call/wake-marker";
import { readPostedBody } from "@zoonk/learner-web/lib/http/read-posted-body";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { after } from "next/server";
import { z } from "zod";

const bodySchema = z.strictObject({ company: z.string().min(1), runId: uuidSchema() });

type Refused = Exclude<ConnectedPracticeCall, { status: "ready" }>;

const SAID_AS_IT_IS = new Set(["callInProgress", "callsPaused", "previousConnectionClosing"]);
const OVER = new Set(["conversationEnded", "notFound"]);

/** Nobody's own plan or allowance stops a practice call. */
function toRefusal({ status }: Refused): ConnectedCall {
  if (OVER.has(status)) {
    return { status: "ended" };
  }

  return connectedCallSchema.parse({ status: SAID_AS_IT_IS.has(status) ? status : "failed" });
}

export async function POST(request: Request): Promise<Response> {
  const body = await readPostedBody(request, bodySchema);

  if (body instanceof Response) {
    return body;
  }

  const connected = await connectPracticeCall({ ...body, takeover: false });

  if (connected.status !== "ready") {
    return answerCall(toRefusal(connected));
  }

  after(() => wakeMarker(body));

  const { setup } = connected;
  const { connectionId } = setup;

  return answerCall({
    setup: { ...setup, sessionUrl: getCallAddress({ ...body, connectionId }) },
    status: "ready",
  } satisfies ConnectedCall);
}

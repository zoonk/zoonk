import {
  type ConnectedCall,
  connectedCallSchema,
  getCallAddress,
} from "@/lib/practice-call-contract";
import { answerCall, readCallBody } from "@/lib/practice-call-request";
import {
  type ConnectedPracticeCall,
  connectPracticeCall,
} from "@zoonk/core/practice/call/connect-call";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const bodySchema = z.strictObject({ company: z.string().min(1), runId: uuidSchema() });

type Refused = Exclude<ConnectedPracticeCall, { status: "ready" }>;

const SAID_AS_IT_IS = new Set(["callInProgress", "callsPaused", "previousConnectionClosing"]);
const OVER = new Set(["conversationEnded", "notFound"]);

/** What the page can say about it. Nobody's own plan or allowance stops a practice call. */
function toRefusal({ status }: Refused): ConnectedCall {
  if (OVER.has(status)) {
    return { status: "ended" };
  }

  return connectedCallSchema.parse({ status: SAID_AS_IT_IS.has(status) ? status : "failed" });
}

/** Holds the time of one connection of a practice call, before the browser's sound is set up. */
export async function POST(request: Request): Promise<Response> {
  const body = await readCallBody(request, bodySchema);

  if (body instanceof Response) {
    return body;
  }

  const connected = await connectPracticeCall({ ...body, takeover: false });

  if (connected.status !== "ready") {
    return answerCall(toRefusal(connected));
  }

  const { setup } = connected;
  const { connectionId } = setup;

  return answerCall({
    setup: { ...setup, sessionUrl: getCallAddress({ ...body, connectionId }) },
    status: "ready",
  } satisfies ConnectedCall);
}

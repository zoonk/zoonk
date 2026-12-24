import { answerCall, readCallBody, refuseCall } from "@/lib/practice-call-request";
import { liveCallSdpInputSchema } from "@zoonk/core/live-calls/live-call-setup-contract";
import { leavePracticeCall, redeemPracticeCallSdp } from "@zoonk/core/practice/call/connect-call";
import { isSameOriginRequest } from "@zoonk/learner-web/lib/http/is-same-origin-request";
import { reportFailure } from "@zoonk/utils/logger";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

type Context = RouteContext<"/api/practice/calls/[connection]">;

const CREATED = 201;
const FORBIDDEN = 403;
const REFUSED = 409;

const callSchema = z.object({
  company: z.string().min(1),
  connectionId: uuidSchema(),
  runId: uuidSchema(),
});

async function readCall(request: Request, { params }: Context) {
  const { searchParams } = new URL(request.url);
  const { connection } = await params;

  return callSchema.safeParse({
    company: searchParams.get("company"),
    connectionId: connection,
    runId: searchParams.get("run"),
  }).data;
}

/** Answers the browser's one offer with the voice. */
export async function POST(request: Request, context: Context): Promise<Response> {
  const [call, input] = await Promise.all([
    readCall(request, context),
    readCallBody(request, liveCallSdpInputSchema),
  ]);

  if (!call) {
    return refuseCall();
  }

  if (input instanceof Response) {
    return input;
  }

  const answered = await redeemPracticeCallSdp({ ...call, input });

  if (answered.status === "ready") {
    return answerCall({ protocol: answered.protocol, sdp: answered.sdp }, CREATED);
  }

  if ("error" in answered) {
    reportFailure("A practice call didn't start", { error: answered.error, key: "practice" });
  }

  return refuseCall(REFUSED);
}

/** The browser left the call, even as its tab closes. */
export async function DELETE(request: Request, context: Context): Promise<Response> {
  if (!isSameOriginRequest(request.headers)) {
    return refuseCall(FORBIDDEN);
  }

  const call = await readCall(request, context);
  const left = call ? await leavePracticeCall(call) : null;
  return left?.status === "ended" ? answerCall({ status: "ended" }) : refuseCall();
}

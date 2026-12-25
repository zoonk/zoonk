import { type heardLineSchema } from "@/lib/practice-call-contract";
import { refuseCall, streamCallAnswer } from "@/lib/practice-call-request";
import {
  type HearingCallLine,
  hearCallLine,
  heardCallLineInput,
} from "@zoonk/core/practice/call/hear-call-line";
import { readPostedBody } from "@zoonk/learner-web/lib/http/read-posted-body";
import { reportFailure } from "@zoonk/utils/logger";
import { after } from "next/server";
import { type z } from "zod";

async function toAnswer({
  answer,
}: HearingCallLine): Promise<z.infer<typeof heardLineSchema> | null> {
  const heard = await answer;

  if (heard.status !== "ready") {
    return null;
  }

  const { danger, goalsDone, goOn, leaves, note } = heard.data;
  return { goOn, goalsDone, isDanger: danger !== null, leaves, note };
}

export async function POST(
  request: Request,
  { params }: RouteContext<"/api/practice/calls/[connection]/line">,
): Promise<Response> {
  const body = await readPostedBody(request, heardCallLineInput.omit({ connectionId: true }));

  if (body instanceof Response) {
    return body;
  }

  const { connection } = await params;
  const line = heardCallLineInput.safeParse({ ...body, connectionId: connection });
  const hearing = line.success ? await hearCallLine(line.data) : null;

  if (hearing?.status !== "ready") {
    return refuseCall();
  }

  const { over } = hearing.data;

  after(() =>
    over.catch((error: unknown) => {
      reportFailure("A line of a practice call wasn't heard", { error, key: "practice" });
    }),
  );

  return streamCallAnswer(toAnswer(hearing.data));
}

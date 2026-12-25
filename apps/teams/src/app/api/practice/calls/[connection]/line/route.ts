import { type heardLineSchema } from "@/lib/practice-call-contract";
import { answerNothing, refuseCall, streamCallAnswer } from "@/lib/practice-call-request";
import {
  type HearingCallLine,
  hearCallLine,
  heardCallLineInput,
} from "@zoonk/core/practice/call/hear-call-line";
import { isOnCall, onCallInput } from "@zoonk/core/practice/call/is-on-call";
import { readPostedBody } from "@zoonk/learner-web/lib/http/read-posted-body";
import { toError, withoutPayload } from "@zoonk/utils/error";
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

type Context = RouteContext<"/api/practice/calls/[connection]/line">;

/**
 * Asked before the first line, since a server that just started took 2 s before it could read one. It only loads
 * what a line needs: this file's code and a connection to the database.
 */
export async function GET(request: Request, { params }: Context): Promise<Response> {
  const { searchParams } = new URL(request.url);
  const { connection } = await params;

  const call = onCallInput.safeParse({
    company: searchParams.get("company"),
    connectionId: connection,
    runId: searchParams.get("run"),
  });

  const isTheirs = call.success && (await isOnCall(call.data));
  return isTheirs ? answerNothing() : refuseCall();
}

export async function POST(request: Request, { params }: Context): Promise<Response> {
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
      reportFailure("A line of a practice call wasn't heard", {
        error: withoutPayload(toError(error)),
        key: "practice",
      });
    }),
  );

  return streamCallAnswer(toAnswer(hearing.data));
}

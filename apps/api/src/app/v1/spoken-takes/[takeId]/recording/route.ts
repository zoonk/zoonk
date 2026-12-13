import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { invalidAudioError } from "@/lib/language-errors";
import {
  spokenTakePathParamsSchema,
  spokenTakeRecordingFieldsSchema,
} from "@/lib/openapi/schemas/spoken-takes";
import { readAudioForm, readPathParams } from "@/lib/request-input";
import { shareDisputedTake } from "@zoonk/core/spoken-takes/share-disputed-take";
import { spokenTakeRecordingSchema } from "@zoonk/core/spoken-takes/spoken-take-contract";
import { type NextRequest, NextResponse } from "next/server";

async function createRecording(
  request: NextRequest,
  context: RouteContext<"/v1/spoken-takes/[takeId]/recording">,
) {
  const [form, path] = await Promise.all([
    readAudioForm(request, spokenTakeRecordingFieldsSchema),
    readPathParams(context, spokenTakePathParamsSchema),
  ]);

  const result = await shareDisputedTake({ audio: form.audio, takeId: path.takeId });

  if (result.status === "unauthorized") {
    return errors.unauthorized();
  }

  if (result.status === "notFound") {
    return errors.notFound("Disputed take not found");
  }

  if (result.status === "invalidAudio") {
    return invalidAudioError();
  }

  return NextResponse.json(spokenTakeRecordingSchema.parse(result));
}

export const POST = withApiErrorBoundary("/v1/spoken-takes/[takeId]/recording", createRecording);

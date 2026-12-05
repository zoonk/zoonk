import { type RealVoiceCase } from "@/tasks/assess-pronunciation/real-voice-cases";
import { labeledDisputedTakeSchema } from "@zoonk/core/spoken-takes/spoken-take-contract";
import z from "zod";
import { STAFF_NOT_LOGGED_IN, runStaffCommand } from "./staff";

const recordedTakesSchema = z.object({
  takes: z.array(labeledDisputedTakeSchema.extend({ audio: z.base64() })),
});

type RecordedTake = z.infer<typeof recordedTakesSchema>["takes"][number];

/**
 * A staff listener's label as the bench's expectations: an understandable take should pass with
 * nothing flagged, one they couldn't understand should flag exactly their words. The API leaves
 * unusable takes out.
 */
function toDisputedCase(take: RecordedTake): RealVoiceCase {
  return {
    bytes: new Uint8Array(Buffer.from(take.audio, "base64")),
    flaggedWords: take.label === "notUnderstandable" ? take.flaggedWords : [],
    id: `disputed-${take.language}-${take.id}`,
    language: take.language,
    learnerLanguage: take.learnerLanguage,
    mediaType: take.mediaType,
    source: "disputed",
    targetText: take.targetText,
    unscoredWords: take.unscoredWords,
  };
}

function hasExitStatus(error: unknown, status: number): boolean {
  return error instanceof Error && "status" in error && error.status === status;
}

/**
 * Every labeled take still inside its 90 days, with its recording, through the staff API with this
 * machine's `pnpm zoonk login`. Null without a login: the CLI has already said how to get one.
 */
export function loadDisputedCases(): RealVoiceCase[] | null {
  try {
    const { takes } = recordedTakesSchema.parse(runStaffCommand(["staff", "disputed-takes"]));
    return takes.map((take) => toDisputedCase(take));
  } catch (error) {
    if (hasExitStatus(error, STAFF_NOT_LOGGED_IN)) {
      return null;
    }

    throw error;
  }
}

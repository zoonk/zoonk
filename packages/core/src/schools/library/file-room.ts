import "server-only";
import { type ContentStage } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { askSchoolNow } from "../access/run-school-capability";
import { type TeachingTrack } from "../teaching/list-teaching";
import { seeClassToPlan } from "../teaching/see-plan";
import { getTeachingLanguage } from "../teaching/teaching-days";
import { pickStage } from "../work/old-enough";
import { readTrackNow } from "./teaching-tracks";

export const forClass = z.strictObject({ classSubjectId: uuidSchema(), gradeKey: z.string() });

export type ForClass = z.output<typeof forClass>;
export type Reason = "failed" | "noWords" | "tooLong" | "tooMany" | "tooYoung";
export type Refused = { reason: Reason; status: "refused" } | { status: "notFound" | "signedOut" };

export const refused = (reason: Reason) => ({ reason, status: "refused" }) as const;

export type Room = { language: string; stage: ContentStage | null; track: TeachingTrack };

/** The class it's for, when whoever asks teaches it, their school lets them, and somebody writes for that age. */
export async function openRoom({
  classSubjectId,
  gradeKey,
}: ForClass): Promise<Refused | (Room & { status: "ready" })> {
  const [seen, track] = await Promise.all([
    askSchoolNow(seeClassToPlan, { classSubjectId, gradeKey }),
    readTrackNow({ classSubjectId, gradeKey }),
  ]);

  if (seen.status === "signedOut") {
    return { status: "signedOut" };
  }

  if (seen.status !== "ready" || !seen.data.writesFromFiles || !track) {
    return { status: "notFound" };
  }

  const { age } = track;
  const stage = age === null ? undefined : pickStage(age);

  return stage === undefined
    ? refused("tooYoung")
    : { language: getTeachingLanguage(seen.data.languages), stage, status: "ready", track };
}

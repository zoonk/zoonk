import "server-only";
import { randomUUID } from "node:crypto";
import { type Filter, type TransactionClient, matching, tables } from "@zoonk/db";
import { MS_PER_DAY, MS_PER_SECOND } from "@zoonk/utils/date";
import { isJsonObject } from "@zoonk/utils/json";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { type SketchUpload, sketchPhotoAttempt } from "../../library/activities/sketch-contract";
import { runAttemptId } from "./answer-recording";
import { findPlayableStepRows } from "./lesson-rows";
import { findLessonRun } from "./lesson-runs";
import { practiceAnswers } from "./practice-answers";
import { readDeferredStepIds } from "./unchecked-answers";

const PHOTO = "sketch-photo:";
const DAILY_PHOTOS = 30;
type Refused = { status: "invalidPathname" } | { status: "slowDown"; retryAfterSeconds: number };
type Input = SketchUpload & { userId: string; key: string };

async function openAttempt(tx: TransactionClient, { userId, stepId, runId, key }: Input) {
  const [row] = await findPlayableStepRows({ stepIds: [stepId], tx, userId });

  if (
    !row ||
    row.kind !== "activity" ||
    !isJsonObject(row.content) ||
    row.content.template !== "sketch" ||
    !row.content.practice
  ) {
    return null;
  }

  const run = await findLessonRun({ client: tx, lessonId: row.lessonId, runId, userId });

  if (!run || (run.endedAt && !readDeferredStepIds([run]).includes(stepId))) {
    return null;
  }

  const id = runAttemptId({ key, run, stepId, userId });

  if (
    practiceAnswers([run]).some((answer) => answer.id === id) ||
    (await tx.query.modelGrades.findFirst({ columns: { id: true }, where: { id } }))
  ) {
    return null;
  }

  return id;
}

export async function reserveSketchPhoto({
  pathname,
  sketch,
  ttlMs,
  userId,
}: {
  pathname: string;
  sketch: SketchUpload;
  ttlMs: number;
  userId: string;
}) {
  const key = sketchPhotoAttempt(pathname);

  if (!key) {
    return { status: "invalidPathname" as const };
  }

  return writeLearnerChange<{ status: "allowed"; recordId: string; expiresAt: Date }, Refused>(
    { userId },
    async (tx) => {
      const id = await openAttempt(tx, { ...sketch, key, userId });

      if (!id) {
        return unchanged({ status: "invalidPathname" });
      }

      const now = new Date();
      const where = { key: { like: `${PHOTO}%` }, userId } satisfies Filter<"workClaims">;

      await tx
        .delete(tables.workClaims)
        .where(
          matching.workClaims({
            ...where,
            createdAt: { lte: new Date(now.getTime() - MS_PER_DAY) },
          }),
        );

      // A submitted or expired token no longer holds the attempt, but still counts for the day.
      const photos = await tx.query.workClaims.findMany({ orderBy: { createdAt: "asc" }, where });
      const first = photos[0];
      const prefix = `${PHOTO}${id}:`;

      const live = photos.find(
        (photo) =>
          photo.key.startsWith(prefix) && photo.createdAt.getTime() + ttlMs > now.getTime(),
      );

      const waitUntil =
        first && photos.length >= DAILY_PHOTOS
          ? first.createdAt.getTime() + MS_PER_DAY
          : live && live.createdAt.getTime() + ttlMs;

      if (waitUntil) {
        return unchanged({
          retryAfterSeconds: Math.ceil((waitUntil - now.getTime()) / MS_PER_SECOND),
          status: "slowDown",
        });
      }

      const recordId = prefix + randomUUID();
      await tx.insert(tables.workClaims).values({ createdAt: now, key: recordId, userId });
      return { expiresAt: new Date(now.getTime() + ttlMs), recordId, status: "allowed" };
    },
  );
}

import "server-only";
import { readCv } from "@zoonk/ai/tasks/people/read-cv";
import { db, matching, tables } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getPersonCacheTag } from "../../cache/tags";
import { toUsageClaimTarget } from "../../entitlements/_utils/usage-claim-target";
import { claimUsage } from "../../entitlements/claim-usage";
import { type RefusedUsage } from "../../entitlements/contract";
import { isOwnUploadPathname } from "../../library/sources/create-upload-token";
import {
  deleteUploadedBlob,
  readUploadTime,
  readUploadedBlob,
} from "../../library/sources/upload-blob";
import { readPageOwner } from "../profile/_utils/page-owner";
import { type OwnPageRefusal } from "../profile/write-result";
import { type FilledPage, fillPageFromCv } from "./_utils/fill-page";
import { type CvImportStepName } from "./contract";
import { openCv } from "./open-cv";

export type CvImport = { pathname: string; userId: string };

export type AdmitCvResult =
  | OwnPageRefusal
  | RefusedUsage
  | { cv: CvImport; status: "ready" }
  | { status: "notFound" };

/**
 * Claims the reading of someone's own upload, once however often it's sent. The client names the file
 * and can upload another under that name later, which is a reading of its own. The API starts the run.
 */
export async function admitCvImport(pathname: string): Promise<AdmitCvResult> {
  const owner = await readPageOwner();

  if (owner.status !== "ready") {
    return owner;
  }

  const { userId } = owner;

  if (!isOwnUploadPathname({ pathname, userId })) {
    return { status: "notFound" };
  }

  const uploadedAt = await readUploadTime(pathname);

  if (!uploadedAt) {
    return { status: "notFound" };
  }

  const usage = await claimUsage({
    kind: "assist",
    targetId: toUsageClaimTarget(`${pathname}:${uploadedAt.toISOString()}`),
  });

  return usage.status === "allowed" ? { cv: { pathname, userId }, status: "ready" } : usage;
}

/** Internal, for the run that reads a CV: their page says it's reading until the run lets go. */
export async function holdCvReading({ runId, userId }: { runId: string; userId: string }) {
  await db
    .insert(tables.profiles)
    .values({ cvRunId: runId, userId })
    .onConflictDoUpdate({ set: { cvRunId: runId }, target: tables.profiles.userId });

  revalidateCacheTags([getPersonCacheTag(userId)]);
}

/** Internal. The file is gone from here on, whatever became of its reading. */
export async function endCvReading({ cv, runId }: { cv: CvImport; runId: string }) {
  const blob = await readUploadedBlob(cv.pathname);

  await Promise.all([
    blob && deleteUploadedBlob(blob.url),
    db
      .update(tables.profiles)
      .set({ cvRunId: null })
      .where(matching.profiles({ cvRunId: runId, userId: cv.userId })),
  ]);

  revalidateCacheTags([getPersonCacheTag(cv.userId)]);
}

export type CvImportOutcome =
  | { added: FilledPage; status: "filled" }
  /** Read to its end, with no job, school, project or skill in it. */
  | { status: "nothing" }
  /** A file that doesn't open, or with no words in it. */
  | { status: "unreadable" };

/**
 * Internal, for the run that reads a CV. From the file to the page in one go, so neither the CV nor
 * its words are ever kept, not even between a run's steps.
 */
export async function importCv({
  cv: { pathname, userId },
  onStep,
}: {
  cv: CvImport;
  onStep: (step: CvImportStepName) => Promise<void>;
}): Promise<CvImportOutcome> {
  await onStep("openCv");
  const blob = await readUploadedBlob(pathname);
  const text = blob && (await openCv({ blob, userId }));

  if (!text) {
    return { status: "unreadable" };
  }

  await onStep("findWork");

  const { data: reading } = await readCv({
    analytics: { contentScope: "personal", distinctId: userId },
    cv: text,
  });

  if (Object.values(reading).every((rows) => rows.length === 0)) {
    return { status: "nothing" };
  }

  await onStep("fillPage");
  return { added: await fillPageFromCv({ reading, userId }), status: "filled" };
}

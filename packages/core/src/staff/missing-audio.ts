import "server-only";
import { createHash } from "node:crypto";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { countRows, found, prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { isUuid } from "@zoonk/utils/uuid";
import { uploadAudio } from "../audio/upload-audio";
import { approveStaffWrite } from "./staff-write-approval";
import { type StaffWriteHold } from "./staff-write-hold";

export type MissingAudioResourceKind = "sentence" | "word";

export type MissingAudioResult =
  | StaffWriteHold
  | { status: "forbidden" | "notFound" | "saveFailed" | "saved" | "unauthorized" | "uploadFailed" };

async function resourceExists({
  resourceId,
  resourceKind,
}: {
  resourceId: string;
  resourceKind: MissingAudioResourceKind;
}): Promise<boolean> {
  if (!isUuid(resourceId)) {
    return false;
  }

  const count =
    resourceKind === "word"
      ? await countRows(prisma.orm.public.Word.where({ id: resourceId }))
      : await countRows(prisma.orm.public.Sentence.where({ id: resourceId }));

  return count > 0;
}

async function saveAudioUrl({
  audioUrl,
  resourceId,
  resourceKind,
}: {
  audioUrl: string;
  resourceId: string;
  resourceKind: MissingAudioResourceKind;
}) {
  if (resourceKind === "word") {
    await found(prisma.orm.public.Word.where({ id: resourceId }).updateAll({ audioUrl }));
    return;
  }

  await found(prisma.orm.public.Sentence.where({ id: resourceId }).updateAll({ audioUrl }));
}

/**
 * Uploads a recording staff chose and makes it what learners hear for a word or sentence. The
 * approval covers this exact file, so a signature for one recording can't attach another.
 */
export async function setMissingAudioForAdmin({
  approval,
  audio,
  extension,
  resourceId,
  resourceKind,
}: {
  approval?: PasskeyAssertion;
  audio: Uint8Array;
  extension: string;
  resourceId: string;
  resourceKind: MissingAudioResourceKind;
}): Promise<MissingAudioResult> {
  const audioSha256 = createHash("sha256").update(audio).digest("base64url");

  const gate = await approveStaffWrite({
    approval,
    write: { audioSha256, extension, kind: "setMissingAudio", resourceId, resourceKind },
  });

  if (gate.status !== "ready") {
    return gate;
  }

  if (!(await resourceExists({ resourceId, resourceKind }))) {
    return { status: "notFound" };
  }

  const { data: audioUrl } = await uploadAudio({
    audio,
    fileName: `audio/admin/${resourceKind}/${resourceId}.${extension}`,
  });

  if (!audioUrl) {
    return { status: "uploadFailed" };
  }

  const { error } = await safeAsync(() => saveAudioUrl({ audioUrl, resourceId, resourceKind }));
  return { status: error ? "saveFailed" : "saved" };
}

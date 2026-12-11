"use client";

import { getBrowserApiUrl } from "@/lib/browser-api-url";
import { type SourceReadStatus } from "@zoonk/core/library/sources/source-contract";
import { isSourceReadStatus } from "@zoonk/core/library/sources/source-read-status";
import { received } from "@zoonk/learn/_components/help-limit-notice";
import { type AttachOutcome } from "@zoonk/learn/onboarding/onboarding-actions";
import { safeAsync } from "@zoonk/utils/error";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { getSourceUploadPathname } from "@zoonk/utils/user-blobs";
import { getFromBrowser, postFromBrowser } from "../api/browser-api";
import { getWorkflowAuthHeaders, readBrowserSession } from "../workflow/auth-headers";

const HTTP_UNAUTHORIZED = 401;
const HTTP_UNPROCESSABLE = 422;

const UPLOAD_ACCESS = "private";

function toReadStatus(source: unknown): SourceReadStatus | null {
  const readStatus = isJsonObject(source) ? source.readStatus : null;
  return isSourceReadStatus(readStatus) ? readStatus : null;
}

async function toOutcome(response: Response): Promise<AttachOutcome> {
  const body: unknown = await response.json().catch(() => null);
  const source = isJsonObject(body) ? body.source : null;
  const id = getString(source, "id");
  const readStatus = toReadStatus(source);

  if (response.ok && id && readStatus) {
    return {
      source: { id, readStatus, title: getString(source, "title") ?? "" },
      status: "attached",
    };
  }

  // Only a refused upload reads its limit, so that reader loads with the refusal.
  const { data: refusals } = await safeAsync(
    () => import("@zoonk/player/questions/lesson-question-refusal"),
  );

  const refusal = refusals?.getUsageRefusal(body);

  if (refusal?.kind === "usageLimit") {
    const { availableAt, period, tier } = refusal;
    return received({ availableAt, period, status: "limitReached", tier });
  }

  if (refusal) {
    return refusal.kind === "slowDown" ? { status: "slowDown" } : { status: "signInRequired" };
  }

  switch (response.status) {
    case HTTP_UNAUTHORIZED:
      return { status: "signInRequired" };
    case HTTP_UNPROCESSABLE:
      return { status: "unsupported" };
    default:
      return { status: "failed" };
  }
}

/** Onboarding's paperclip attaches before the goal exists. */
type AttachGoal = { goalId?: string };

async function registerUpload(body: Record<string, string | undefined>): Promise<AttachOutcome> {
  const response = await postFromBrowser({ body, path: "/v1/uploads" });
  return response ? toOutcome(response) : { status: "failed" };
}

export function attachGoalText({
  goalId,
  language,
  text,
  title,
}: AttachGoal & { language: string; text: string; title?: string }): Promise<AttachOutcome> {
  return registerUpload({ goalId, kind: "text", language, text, title });
}

export function attachGoalLink({
  goalId,
  language,
  url,
}: AttachGoal & { language: string; url: string }): Promise<AttachOutcome> {
  return registerUpload({ goalId, kind: "link", language, url });
}

export async function attachGoalFile({
  file,
  goalId,
  language,
}: AttachGoal & { file: File; language: string }): Promise<AttachOutcome> {
  // The auth and Blob clients load with the first file, so the screens with a paperclip don't
  // ship them (Blob's brings a JWT library along).
  const { data: loaded, error: loadError } = await safeAsync(() =>
    Promise.all([readBrowserSession(), import("@vercel/blob/client")]),
  );

  if (loadError) {
    return { status: "failed" };
  }

  const [{ data: session }, { uploadPresigned }] = loaded;

  if (!session || session.user.isAnonymous) {
    return { status: "signInRequired" };
  }

  const headers = await getWorkflowAuthHeaders();
  const pathname = getSourceUploadPathname({ fileName: file.name, userId: session.user.id });

  const { data: blob, error } = await safeAsync(() =>
    uploadPresigned(pathname, file, {
      access: UPLOAD_ACCESS,
      handleUploadUrl: `${getBrowserApiUrl()}/v1/uploads/tokens`,
      headers,
    }),
  );

  if (error) {
    return { status: "failed" };
  }

  return registerUpload({
    fileName: file.name,
    goalId,
    kind: "file",
    language,
    pathname: blob.pathname,
  });
}

/** Null when it couldn't be checked, the source is gone included. */
export async function readUploadStatus(sourceId: string): Promise<SourceReadStatus | null> {
  const response = await getFromBrowser(`/v1/sources/${encodeURIComponent(sourceId)}`);

  if (!response?.ok) {
    return null;
  }

  return toReadStatus(await response.json().catch(() => null));
}

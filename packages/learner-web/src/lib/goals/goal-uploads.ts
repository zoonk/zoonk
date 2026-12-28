"use client";

import { type SketchUpload } from "@zoonk/core/library/activities/sketch-contract";
import {
  GUEST_MAX_UPLOAD_BYTES,
  type GuestMaterialBound,
} from "@zoonk/core/library/sources/guest-material-bounds";
import { type SourceReadStatus } from "@zoonk/core/library/sources/source-contract";
import {
  CSV_CONTENT_TYPE,
  MAX_SKETCH_PHOTO_BYTES,
  MAX_SOURCE_UPLOAD_BYTES,
  isSourceUploadContentType,
} from "@zoonk/core/library/sources/source-limits";
import { isSourceReadStatus } from "@zoonk/core/library/sources/source-read-status";
import { received } from "@zoonk/learn/_components/live-limit";
import { type AttachOutcome } from "@zoonk/learn/onboarding/onboarding-actions";
import { safeAsync } from "@zoonk/utils/error";
import { httpStatus } from "@zoonk/utils/http-status";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { getSourceUploadPathname } from "@zoonk/utils/user-blobs";
import { getFromBrowser, postFromBrowser } from "../api/browser-api";
import { getBrowserApiUrl } from "../browser-api-url";
import { readSentOnboardingMissions } from "../onboarding-missions/read-sent-missions";
import { getWorkflowAuthHeaders, readBrowserSession } from "../workflow/auth-headers";

const UPLOAD_ACCESS = "private";
const UPLOAD_TOKENS_PATH = "/v1/uploads/tokens";

function toReadStatus(source: unknown): SourceReadStatus | null {
  const readStatus = isJsonObject(source) ? source.readStatus : null;
  return isSourceReadStatus(readStatus) ? readStatus : null;
}

const GUEST_BOUNDS = new Set<unknown>(["characters", "pages"] satisfies GuestMaterialBound[]);

function isGuestBound(value: unknown): value is GuestMaterialBound {
  return GUEST_BOUNDS.has(value);
}

/** A guest's file past their bounds is refused whole, with the bound it's past. */
function readGuestBound(body: unknown): GuestMaterialBound | null {
  const error = isJsonObject(body) ? body.error : null;
  const details = isJsonObject(error) ? error.details : null;
  const bound = isJsonObject(details) ? details.bound : null;
  return isGuestBound(bound) ? bound : null;
}

/** `title` names what was sent, so a refusal can say it on the item's chip. */
async function toOutcome({
  response,
  title,
}: {
  response: Response;
  title: string;
}): Promise<AttachOutcome> {
  const body: unknown = await response.json().catch(() => null);
  const source = isJsonObject(body) ? body.source : null;
  const id = getString(source, "id");
  const readStatus = toReadStatus(source);

  if (response.ok && id && readStatus) {
    return {
      onboardingMissions: await readSentOnboardingMissions(body),
      source: { id, readStatus, title: getString(source, "title") ?? "" },
      status: "attached",
    };
  }

  const bound = readGuestBound(body);

  if (bound) {
    return { bound, status: "overBound", title };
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
    case httpStatus.unauthorized:
      return { status: "signInRequired" };
    case httpStatus.unprocessableEntity:
      return { status: "unsupported" };
    default:
      return { status: "failed" };
  }
}

/**
 * Onboarding's paperclip attaches before the goal exists. A free tool's box takes a guest's photo
 * or page too (`guest`); the goal box still asks a guest for an account first.
 */
type AttachGoal = { goalId?: string; guest?: boolean };

async function registerUpload({
  body,
  title,
}: {
  body: Record<string, string | undefined>;
  title: string;
}): Promise<AttachOutcome> {
  const response = await postFromBrowser({ body, path: "/v1/uploads" });
  return response ? toOutcome({ response, title }) : { status: "failed" };
}

export function attachGoalText({
  goalId,
  language,
  text,
  title,
}: AttachGoal & { language: string; text: string; title?: string }): Promise<AttachOutcome> {
  return registerUpload({
    body: { goalId, kind: "text", language, text, title },
    title: title ?? "",
  });
}

export function attachGoalLink({
  goalId,
  language,
  url,
}: AttachGoal & { language: string; url: string }): Promise<AttachOutcome> {
  return registerUpload({ body: { goalId, kind: "link", language, url }, title: url });
}

/** The same private, single PUT as the native clients. The SDK's uploadPresigned discards non-2xx bodies. */
async function putFile({
  material,
  file,
  pathname,
  response,
}: {
  file: File;
  pathname: string;
  response: Response;
  material: boolean;
}) {
  const body: unknown = await response.json();
  const payload = isJsonObject(body) ? body.presignedUrlPayload : null;
  const delegation = getString(payload, "delegationToken");
  const signature = getString(payload, "signature");
  const params = isJsonObject(payload) ? payload.params : null;

  if (!delegation || !signature || !isJsonObject(params)) {
    return false;
  }

  const { parseStoreIdFromDelegationToken } = await import("@vercel/blob");
  const store = parseStoreIdFromDelegationToken(delegation);
  const url = new URL("https://vercel.com/api/blob/");
  url.searchParams.set("pathname", pathname);

  for (const [key, value] of Object.entries(params)) {
    if (typeof value !== "string" || !key.startsWith("vercel-blob-")) {
      return false;
    }

    url.searchParams.set(key, value);
  }

  url.searchParams.set("vercel-blob-delegation", delegation);
  url.searchParams.set("vercel-blob-signature", signature);

  const { data: uploaded } = await safeAsync(() =>
    fetch(url, {
      body: file,
      headers: {
        "x-api-blob-request-attempt": "0",
        "x-api-blob-request-id": `${store}:${Date.now()}:${crypto.randomUUID()}`,
        "x-api-version": "13",
        "x-vercel-blob-access": UPLOAD_ACCESS,
        "x-vercel-blob-store-id": store,
      },
      method: "PUT",
    }),
  );

  if (uploaded && uploaded.status < httpStatus.internalError) {
    return uploaded.ok;
  }

  if (!material) {
    return false;
  }

  // A lost connection or Blob outage still gets the SDK's retries. Reusing the signed
  // pathname keeps the same allowance claim, even on the learner's last upload.
  const { uploadPresigned } = await import("@vercel/blob/client");

  const blob = await uploadPresigned(pathname, file, {
    access: UPLOAD_ACCESS,
    handleUploadUrl: `${getBrowserApiUrl()}${UPLOAD_TOKENS_PATH}`,
    headers: await getWorkflowAuthHeaders(),
  });

  return blob.pathname === pathname;
}

function signUpload(pathname: string, use: { purpose?: "page"; sketch?: SketchUpload } = {}) {
  return postFromBrowser({
    body: {
      payload: { clientPayload: null, multipart: false, pathname, ...use },
      type: "blob.generate-presigned-url",
    },
    path: UPLOAD_TOKENS_PATH,
  });
}

export async function uploadSketch({ file, ...sketch }: SketchUpload & { file: File }) {
  const { data: session } = await readBrowserSession();

  if (!session || file.type !== "image/jpeg" || file.size > MAX_SKETCH_PHOTO_BYTES) {
    return null;
  }

  const pathname = `sources/${session.user.id}/sketch-${crypto.randomUUID()}.jpg`;
  const response = await signUpload(pathname, { sketch });

  return response?.ok && (await putFile({ file, material: false, pathname, response }))
    ? pathname
    : null;
}

/** A picture or a CV for one's own page, which takes none of the uploads their material counts. */
export async function uploadForPage(file: File): Promise<string | null> {
  const { data: session } = await readBrowserSession();

  if (!session || file.size > MAX_SOURCE_UPLOAD_BYTES) {
    return null;
  }

  const pathname = getSourceUploadPathname({ fileName: file.name, userId: session.user.id });
  const response = await signUpload(pathname, { purpose: "page" });

  return response?.ok && (await putFile({ file, material: false, pathname, response }))
    ? pathname
    : null;
}

/** A computer with Excel calls a CSV file an Excel one, which its bytes aren't. */
function withCsvType(file: File): File {
  return file.name.toLowerCase().endsWith(".csv") && file.type !== CSV_CONTENT_TYPE
    ? new File([file], file.name, { type: CSV_CONTENT_TYPE })
    : file;
}

export async function attachGoalFile({
  file: picked,
  goalId,
  guest = false,
  language,
}: AttachGoal & { file: File; language: string }): Promise<AttachOutcome> {
  const file = withCsvType(picked);
  const { data: result, error } = await safeAsync(() => readBrowserSession());

  if (error || result.error) {
    return { status: "failed" };
  }

  const session = result.data;

  if (!session || (session.user.isAnonymous && !guest)) {
    return { status: "signInRequired" };
  }

  // Blob refuses a guest's bigger file anyway; saying so first spares the upload and its count.
  if (session.user.isAnonymous && file.size > GUEST_MAX_UPLOAD_BYTES) {
    return { bound: "size", status: "overBound", title: file.name };
  }

  if (file.size > MAX_SOURCE_UPLOAD_BYTES || (file.type && !isSourceUploadContentType(file.type))) {
    return { status: "unsupported" };
  }

  const pathname = getSourceUploadPathname({ fileName: file.name, userId: session.user.id });

  const response = await signUpload(pathname);

  if (!response?.ok) {
    return response ? toOutcome({ response, title: file.name }) : { status: "failed" };
  }

  const { data: uploaded } = await safeAsync(() =>
    putFile({ file, material: true, pathname, response }),
  );

  if (!uploaded) {
    return { status: "failed" };
  }

  return registerUpload({
    body: { fileName: file.name, goalId, kind: "file", language, pathname },
    title: file.name,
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

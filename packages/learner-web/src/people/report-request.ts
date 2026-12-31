"use client";

import { type ReportReason } from "@zoonk/db/enums";
import { sendFromBrowser } from "../lib/api/browser-api";

/** Works signed out too, so whoever finds a page about themselves can say so. */
export async function sendReport({
  projectId,
  username,
  ...input
}: {
  projectId?: string;
  reason: ReportReason;
  username: string;
  words: string;
}): Promise<boolean> {
  const response = await sendFromBrowser({
    body: input,
    method: "POST",
    path: projectId
      ? `/v1/people/${username}/projects/${projectId}/reports`
      : `/v1/people/${username}/reports`,
  });

  return Boolean(response?.ok);
}

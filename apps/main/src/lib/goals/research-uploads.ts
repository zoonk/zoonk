"use client";

import { type UploadAnswer } from "@zoonk/learn/research/upload-request-card";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { postFromBrowser } from "../api/browser-api";

export async function answerUploadRequest({
  goalId,
  sourceIds,
}: {
  goalId: string;
  sourceIds: string[];
}): Promise<UploadAnswer> {
  const response = await postFromBrowser({ body: { goalId, sourceIds }, path: "/v1/research" });

  if (!response) {
    return "failed";
  }

  if (response.ok) {
    return "answered";
  }

  const body: unknown = await response.json().catch(() => null);
  const code = getString(isJsonObject(body) ? body.error : null, "code");

  if (code === "UPLOAD_UNREADABLE") {
    return "unreadable";
  }

  return code === "UPLOAD_ALREADY_READ" ? "alreadyRead" : "failed";
}

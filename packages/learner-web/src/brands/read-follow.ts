"use client";

import { safeAsync } from "@zoonk/utils/error";
import { isJsonObject } from "@zoonk/utils/json";
import { getFromBrowser } from "../lib/api/browser-api";
import { type FollowTarget, getFollowPath } from "./follow-request";

/**
 * Null when it couldn't be read; a press then finds out by itself. Checked by hand, since a schema
 * would have every visitor of a company's page download the library that reads it.
 */
export async function readFollow(
  target: FollowTarget,
): Promise<{ following: boolean; needsAgreement: boolean } | null> {
  const response = await getFromBrowser(getFollowPath(target));

  if (!response?.ok) {
    return null;
  }

  const { data } = await safeAsync<unknown>(() => response.json());

  return isJsonObject(data)
    ? { following: data.following === true, needsAgreement: data.needsAgreement === true }
    : null;
}

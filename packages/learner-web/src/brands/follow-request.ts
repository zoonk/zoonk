"use client";

import { safeAsync } from "@zoonk/utils/error";
import { z } from "zod";
import { getFromBrowser, sendFromBrowser } from "../lib/api/browser-api";

const CONFLICT = 409;

type FollowOutcome = "agreementNeeded" | "failed" | "saved";

const followSchema = z.object({ following: z.boolean(), needsAgreement: z.boolean() });

/** Null when it couldn't be read; a press then finds out by itself. */
export async function readFollow(brandId: string): Promise<z.infer<typeof followSchema> | null> {
  const response = await getFromBrowser(`/v1/me/brands/${brandId}/follow`);

  if (!response?.ok) {
    return null;
  }

  const { data } = await safeAsync<unknown>(() => response.json());
  return followSchema.safeParse(data).data ?? null;
}

/** `agreed` once the person accepted that the company sees their name and email. */
export async function sendFollow({
  agreed,
  brandId,
}: {
  agreed: boolean;
  brandId: string;
}): Promise<FollowOutcome> {
  const response = await sendFromBrowser({
    body: agreed ? { agreed } : {},
    method: "PUT",
    path: `/v1/me/brands/${brandId}/follow`,
  });

  if (response?.status === CONFLICT) {
    return "agreementNeeded";
  }

  return response?.ok ? "saved" : "failed";
}

export async function sendUnfollow(brandId: string): Promise<boolean> {
  const response = await sendFromBrowser({
    method: "DELETE",
    path: `/v1/me/brands/${brandId}/follow`,
  });

  return Boolean(response?.ok);
}

/** The company stops seeing the person at once, whatever they had agreed to. */
export async function sendStopSharing(brandId: string): Promise<boolean> {
  const response = await sendFromBrowser({
    method: "DELETE",
    path: `/v1/me/brands/${brandId}/sharing`,
  });

  return Boolean(response?.ok);
}

/** Sent as the brand's page opens, so it outlives this one and never holds up the tap. */
export function sendNewsSeen(brandId: string): void {
  void sendFromBrowser({
    keepalive: true,
    method: "POST",
    path: `/v1/me/brands/${brandId}/news-views`,
  });
}

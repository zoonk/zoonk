"use client";

import { sendFromBrowser } from "../lib/api/browser-api";

const CONFLICT = 409;

type FollowOutcome = "agreementNeeded" | "failed" | "saved";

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

"use client";

import { httpStatus } from "@zoonk/utils/http-status";
import { sendFromBrowser } from "../lib/api/browser-api";

/** What someone follows: a company, or one of its products. */
export type FollowTarget = { id: string; kind: "brand" | "product" };

export function getFollowPath({ id, kind }: FollowTarget) {
  return `/v1/me/${kind === "brand" ? "brands" : "products"}/${id}/follow` as const;
}

type FollowOutcome = "agreementNeeded" | "failed" | "saved";

/** `agreed` once the person accepted that the company sees their name and email. */
export async function sendFollow({
  agreed,
  target,
}: {
  agreed: boolean;
  target: FollowTarget;
}): Promise<FollowOutcome> {
  const response = await sendFromBrowser({
    body: agreed ? { agreed } : {},
    method: "PUT",
    path: getFollowPath(target),
  });

  if (response?.status === httpStatus.conflict) {
    return "agreementNeeded";
  }

  return response?.ok ? "saved" : "failed";
}

export async function sendUnfollow(target: FollowTarget): Promise<boolean> {
  const response = await sendFromBrowser({ method: "DELETE", path: getFollowPath(target) });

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

/** Sent as what's new opens, so it outlives this page and never holds up the tap. */
export function sendNewsSeen({ id, kind }: FollowTarget): void {
  void sendFromBrowser({
    keepalive: true,
    method: "POST",
    path: `/v1/me/${kind === "brand" ? "brands" : "products"}/${id}/news-views`,
  });
}

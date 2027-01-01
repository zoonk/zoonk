"use client";

import {
  type BrandRequestView,
  brandRequestViewSchema,
} from "@zoonk/core/brands/problems/brand-request-contract";
import { httpStatus } from "@zoonk/utils/http-status";
import { getFromBrowser } from "../lib/api/browser-api";

const GONE_STATUSES = new Set<number>([httpStatus.unauthorized, httpStatus.notFound]);

/** Null when it isn't this person's anymore, such as after they logged out. Throws when it couldn't be read. */
export async function readCompanyRequest(requestId: string): Promise<BrandRequestView | null> {
  const response = await getFromBrowser(`/v1/brand-requests/${requestId}`);

  if (response && GONE_STATUSES.has(response.status)) {
    return null;
  }

  if (!response?.ok) {
    throw new Error("A company request couldn't be read");
  }

  return brandRequestViewSchema.parse(await response.json());
}

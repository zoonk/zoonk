import { type BrandRequestView } from "@zoonk/core/brands/problems/brand-request-contract";

/** The request a press just sent, for its page to draw at once while the server's copy arrives. */
let sent: BrandRequestView | null = null;

export function handOffRequest(request: BrandRequestView): void {
  sent = request;
}

export function findSentRequest(requestId: string): BrandRequestView | null {
  return sent?.id === requestId ? sent : null;
}

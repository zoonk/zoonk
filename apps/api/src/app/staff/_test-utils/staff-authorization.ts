import { headers } from "next/headers";
import { vi } from "vitest";

/** Staff capabilities read the token from `headers()`, which Next.js answers from the request. */
export function sendStaffAuthorization(authorization?: string) {
  vi.mocked(headers).mockResolvedValue(new Headers(authorization ? { authorization } : {}));
}

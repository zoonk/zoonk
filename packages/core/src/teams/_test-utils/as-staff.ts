import { vi } from "vitest";
import { getStaffSessionUser } from "../../staff/_utils/staff-session";

/** One of our team is signed in. The test file mocks the session. */
export function asStaff(userId: string): void {
  vi.mocked(getStaffSessionUser).mockResolvedValue({ status: "ready", userId });
}

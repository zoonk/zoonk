import { sendEmail } from "@zoonk/mailer";
import { vi } from "vitest";

/** In a test that mocks the mailer: every email goes, and none of the test before is counted. */
export function resetMail(): void {
  vi.mocked(sendEmail).mockReset();
  vi.mocked(sendEmail).mockResolvedValue({ data: new Response(), error: null });
}

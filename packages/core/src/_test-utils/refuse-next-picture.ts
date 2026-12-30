import { checkPagePicture } from "@zoonk/ai/tasks/people/check-page-picture";
import { vi } from "vitest";

/** The next picture checked can't be on a public page. */
export function refuseNextPicture() {
  vi.mocked(checkPagePicture).mockResolvedValueOnce({
    latencyMs: 0,
    model: "",
    probability: 1,
    refused: true,
    requestedModel: "",
    state: "",
    systemPrompt: "",
    usage: { inputTokens: 0, outputTokens: 0 },
  });
}

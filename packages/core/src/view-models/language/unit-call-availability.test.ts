import { isGeminiLiveAvailable } from "@zoonk/ai/tasks/live-calls/gemini-live/gemini-live-session";
import { isGptLiveAvailable } from "@zoonk/ai/tasks/live-calls/gpt-live/gpt-live-session";
import { languageGoalFixture } from "@zoonk/testing/fixtures/language";
import { describe, expect, it, vi } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { getLanguageUnitView } from "./get-language-unit-view";

describe("unit call availability", () => {
  it("reports a pause before the learner chooses a call length, once no provider can take a call", async () => {
    vi.mocked(isGeminiLiveAvailable).mockReturnValue(false);
    vi.mocked(isGptLiveAvailable).mockReturnValue(false);
    const { renting, user } = await languageGoalFixture();
    mockSession(user.id);
    const result = await getLanguageUnitView({ chapterId: renting.id });

    expect(result).toMatchObject({ status: "ready", unit: { conversation: { paused: true } } });
  });
});

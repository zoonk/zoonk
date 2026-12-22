import { languageGoalFixture } from "@zoonk/testing/fixtures/language";
import { describe, expect, it, vi } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { getLanguageUnitView } from "./get-language-unit-view";

// No provider can take a call. Their availability is an external deployment boundary; the view still reads real learner data.
vi.mock("@zoonk/ai/tasks/language/gemini-live/gemini-live-session", () => ({
  closeGeminiLiveSession: vi.fn(),
  isGeminiLiveAvailable: vi.fn(() => false),
}));

vi.mock("@zoonk/ai/tasks/language/gpt-live/gpt-live-session", () => ({
  isGptLiveAvailable: vi.fn(() => false),
}));

describe("unit call availability", () => {
  it("reports a provider pause before the learner chooses a call length", async () => {
    const { renting, user } = await languageGoalFixture();
    mockSession(user.id);
    const result = await getLanguageUnitView({ chapterId: renting.id });

    expect(result).toMatchObject({ status: "ready", unit: { conversation: { paused: true } } });
  });
});

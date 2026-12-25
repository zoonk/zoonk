import { type TutorCardActions, getTutorCards } from "@zoonk/learn/conversation/tutor-cards";
import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { renderLearnScreen } from "../_test-utils/learn-screen";
import { OFFERED_CALL } from "../_test-utils/offered-call";

function renderOffer(offer: typeof OFFERED_CALL) {
  const tools: TutorCardActions["tools"] = {
    getGoalContentCountry: () => null,
    getGoalRegion: () => null,
    getHomeCountry: () => null,
    hrefs: {
      call: ({ chapterId, goalId }) => `/call?chapterId=${chapterId}&goalId=${goalId}`,
      chooseFocus: () => "/focus",
      chooseMock: "/mock",
      course: () => "/course",
      memory: "/memory",
      mistakes: "/mistakes",
      pronunciation: "/pronunciation",
      stats: "/stats",
      subject: () => "/subject",
    },
    sendGoal: vi.fn(),
    setGoalContentCountry: vi.fn(),
    setGoalRegion: vi.fn(),
    setHomeCountry: vi.fn(),

    startTestOut: vi.fn(),
  };

  const cards = getTutorCards({ decide: vi.fn(), tools });

  renderLearnScreen(cards.renderToolOffer(offer));
}

describe("the tutor's call offer", () => {
  it("links to a read-only preview of the offered unit for its own goal", async () => {
    renderOffer(OFFERED_CALL);

    await expect
      .element(page.getByRole("link", { name: "Practice" }))
      .toHaveAttribute(
        "href",
        `/call?chapterId=${OFFERED_CALL.chapterId}&goalId=${OFFERED_CALL.goalId}`,
      );
  });
});

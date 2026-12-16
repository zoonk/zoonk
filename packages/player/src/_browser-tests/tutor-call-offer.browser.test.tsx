import { type TutorToolOffer } from "@zoonk/core/lesson-questions/tutor-tool-offer-contract";
import { type TutorCardActions, getTutorCards } from "@zoonk/learn/conversation/tutor-cards";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "../_test-utils/render";

type CallOffer = Extract<TutorToolOffer, { kind: "conversationCall" }>;

const LEARN_ADAPTERS: React.ComponentProps<typeof LearnProvider>["adapters"] = {
  analytics: { track: vi.fn() },
  linkComponent: ({ children, className, href }) => (
    <a className={className} href={href}>
      {children}
    </a>
  ),
  loadCountries: async () => [],
  routes: {
    buddy: "/buddy",
    journey: "/plan",
    signUp: "/login",
    speaking: "/speaking",
    today: "/",
    upgrade: "/plus",
  },
};

const OFFERED_CALL: CallOffer = {
  call: {
    character: { name: "Ana", role: "recruiter" },
    defaultMinutes: 2,
    limit: null,
    minutes: [1, 2, 3, 5],
    paused: false,
    plusMinutes: [],
  },
  chapterId: "01a11014-0000-7000-8000-000000000002",
  goalId: "01a11014-0000-7000-8000-00000000000a",
  kind: "conversationCall",
  unitTitle: "Talking about your projects",
};

function renderOffer(offer: CallOffer) {
  const tools: TutorCardActions["tools"] = {
    getGoalContentCountry: () => null,
    getGoalRegion: () => null,
    getHomeCountry: () => null,
    hrefs: {
      call: ({ chapterId, goalId }) => `/call?chapterId=${chapterId}&goalId=${goalId}`,
      chooseFocus: () => "/focus",
      chooseMock: "/mock",
      course: () => "/course",
      logbook: "/logbook",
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

  render(<LearnProvider adapters={LEARN_ADAPTERS}>{cards.renderToolOffer(offer)}</LearnProvider>);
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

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
  routes: { buddy: "/buddy", journey: "/plan", signUp: "/login", today: "/", upgrade: "/plus" },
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

function renderOffer(
  offer: CallOffer,
  started: Awaited<ReturnType<TutorCardActions["tools"]["startConversation"]>> = true,
) {
  const startConversation = vi.fn<TutorCardActions["tools"]["startConversation"]>(
    async () => started,
  );

  const tools: TutorCardActions["tools"] = {
    getGoalContentCountry: () => null,
    getGoalRegion: () => null,
    getHomeCountry: () => null,
    hrefs: {
      chooseFocus: "/focus",
      chooseMock: "/mock",
      course: () => "/course",
      logbook: "/logbook",
      memory: "/memory",
      mistakes: "/mistakes",
      pronunciation: "/pronunciation",
      startGoal: () => "/start",
      stats: "/stats",
      subject: () => "/subject",
    },
    setGoalContentCountry: vi.fn(),
    setGoalRegion: vi.fn(),
    setHomeCountry: vi.fn(),
    startConversation,
    startTestOut: vi.fn(),
  };

  const cards = getTutorCards({ decide: vi.fn(), tools });

  render(<LearnProvider adapters={LEARN_ADAPTERS}>{cards.renderToolOffer(offer)}</LearnProvider>);

  return startConversation;
}

describe("the tutor's call offer", () => {
  it("names the call once, and its one button opens the length choice that starts it", async () => {
    const startConversation = renderOffer(OFFERED_CALL);

    await expect.element(page.getByText("Talking about your projects")).toBeVisible();

    await expect
      .element(page.getByText("A short call out loud with Ana, recruiter."))
      .toBeVisible();

    await expect.element(page.getByText("with Ana · recruiter")).not.toBeInTheDocument();

    await page.getByRole("button", { name: "Practice" }).click();

    await expect
      .element(page.getByRole("dialog", { name: "Practice a conversation" }))
      .toBeVisible();

    await page.getByRole("button", { name: "Continue" }).click();

    await expect
      .poll(() => startConversation.mock.calls)
      .toStrictEqual([
        [{ chapterId: OFFERED_CALL.chapterId, goalId: OFFERED_CALL.goalId, minutes: 2 }],
      ]);
  });

  it("says calls are paused when the call it starts finds them paused, and starts it once they're back", async () => {
    const startConversation = renderOffer(OFFERED_CALL, "paused");

    await page.getByRole("button", { name: "Practice" }).click();
    await page.getByRole("button", { name: "Continue" }).click();

    await expect.element(page.getByText("Calls are paused", { exact: true })).toBeVisible();

    await expect
      .element(page.getByText("It's the same for everyone right now. Try again later."))
      .toBeVisible();

    await expect
      .element(page.getByText("The call didn't start. Try again in a moment."))
      .not.toBeInTheDocument();

    startConversation.mockResolvedValueOnce(true);
    await page.getByRole("button", { name: "Continue" }).click();

    await expect
      .element(page.getByRole("dialog", { name: "Practice a conversation" }))
      .not.toBeInTheDocument();

    expect(startConversation).toHaveBeenCalledTimes(2);
  });

  it("shows the call gate when the allowance ran out after the card loaded", async () => {
    const availableAt = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
    const day = availableAt.toLocaleDateString("en-US", { day: "numeric", month: "long" });

    renderOffer(OFFERED_CALL, {
      limit: { availableAt: availableAt.toISOString(), period: "rolling30Days", tier: "free" },
    });

    await page.getByRole("button", { name: "Practice" }).click();
    await page.getByRole("button", { name: "Continue" }).click();

    await expect.element(page.getByText("You've used your call time")).toBeVisible();

    await expect
      .element(page.getByText(`More on ${day}, or subscribe to keep going.`))
      .toBeVisible();

    await expect.element(page.getByRole("link", { name: "Subscribe" })).toBeVisible();

    await expect
      .element(page.getByText("The call didn't start. Try again in a moment."))
      .not.toBeInTheDocument();
  });

  it("brings Continue back once a refused call's time comes back, and Continue starts it", async () => {
    const startConversation = renderOffer(OFFERED_CALL, {
      limit: {
        availableAt: new Date(Date.now() + 1500).toISOString(),
        period: "rolling30Days",
        tier: "free",
      },
    });

    await page.getByRole("button", { name: "Practice" }).click();
    await page.getByRole("button", { name: "Continue" }).click();

    await expect.element(page.getByText("You've used your call time")).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Continue" })).not.toBeInTheDocument();

    await expect.element(page.getByRole("button", { name: "Continue" })).toBeVisible();
    await expect.element(page.getByText("You've used your call time")).not.toBeInTheDocument();

    startConversation.mockResolvedValueOnce(true);
    await page.getByRole("button", { name: "Continue" }).click();

    await expect
      .element(page.getByRole("dialog", { name: "Practice a conversation" }))
      .not.toBeInTheDocument();

    expect(startConversation).toHaveBeenCalledTimes(2);
  });

  it("says calls are paused, with nothing to tap", async () => {
    renderOffer({ ...OFFERED_CALL, call: { ...OFFERED_CALL.call, paused: true } });

    await expect
      .element(page.getByText("Calls are paused for everyone right now. Try again later."))
      .toBeVisible();

    await expect.element(page.getByRole("button", { name: "Practice" })).not.toBeInTheDocument();
  });
});

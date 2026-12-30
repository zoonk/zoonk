import { LimitMainAction } from "@zoonk/learn/_components/help-limit-notice";
import { LessonNotWrittenNotice } from "@zoonk/learn/_components/lesson-not-written-notice";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { CallGate } from "../../../learn/src/language/conversation/challenge-call-gate";
import { GoalLimitNotice } from "../../../learn/src/onboarding/entry/goal-limit-notice";
import { render } from "../_test-utils/render";

const SITE_THAT_SELLS_NOTHING: React.ComponentProps<typeof LearnProvider>["adapters"] = {
  analytics: { track: vi.fn() },
  linkComponent: ({ children, className, href }) => (
    <a className={className} href={href}>
      {children}
    </a>
  ),
  loadCountries: async () => [],
  routes: {
    buddy: "/buddy",
    learn: "/learn",
    practice: "/practice",
    signUp: "/login",
    stages: "/plan",
  },
};

const LIMIT = {
  availableAt: new Date(Date.now() + 36 * 60 * 60 * 1000).toISOString(),
  period: "rolling30Days",
  status: "limitReached",
  tier: "free",
} as const;

describe("a site that sells no subscription", () => {
  it("never mentions subscribing, and still leads somewhere", async () => {
    render(
      <LearnProvider adapters={SITE_THAT_SELLS_NOTHING}>
        <LessonNotWrittenNotice
          linkComponent={SITE_THAT_SELLS_NOTHING.linkComponent}
          onRetry={vi.fn()}
          reason={{ limit: LIMIT, status: "refused" }}
          routes={{ signUp: "/login" }}
        />
        <GoalLimitNotice limit={{ reason: "activeGoals" }} />
        <CallGate form="words" kind="practice" />
        <LimitMainAction limit={LIMIT} />
      </LearnProvider>,
    );

    await expect.element(page.getByText("You’ve used your free lessons")).toBeInTheDocument();

    await expect
      .element(page.getByText("That’s all the goals you can study at once"))
      .toBeInTheDocument();

    await expect.element(page.getByRole("link", { name: "See plan" })).toBeVisible();
    expect(document.body.textContent).not.toMatch(/subscri/iu);
  });
});

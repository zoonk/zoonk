import { type WarmUpDeck } from "@zoonk/core/library/warm-ups/warm-up-contract";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import { UpNext } from "@zoonk/learn/session/up-next";
import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { LESSON_NEXT, LESSON_STOP } from "../_test-utils/next-set";
import { render } from "../_test-utils/render";

const ADAPTERS: React.ComponentProps<typeof LearnProvider>["adapters"] = {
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

const QUESTION = "Which gas do plants take in?";

const DECK: WarmUpDeck = {
  cards: [QUESTION, "Which part of a plant makes food?"].map((question, index) => ({
    id: `card-${index}`,
    options: [
      { correct: true, id: "a", text: "Carbon dioxide" },
      { correct: false, id: "b", text: "Helium" },
    ],
    question,
    reveal: "Plants take in carbon dioxide.",
  })),
  id: crypto.randomUUID(),
  language: "en",
};

describe("the next stop's wait for a lesson whose writing failed", () => {
  it("offers Try again and no quiz, since nothing is being waited for", async () => {
    render(
      <LearnProvider adapters={ADAPTERS}>
        <UpNext
          actions={{ refresh: vi.fn(), start: vi.fn(async () => true) }}
          exitHref="/"
          goalId={crypto.randomUUID()}
          lesson="failed"
          next={LESSON_NEXT}
          shown={{ setId: LESSON_NEXT.set.id, stop: LESSON_STOP }}
          warmUp={DECK}
        />
      </LearnProvider>,
    );

    await expect.element(page.getByRole("button", { name: "Try again" })).toBeVisible();
    await expect.element(page.getByText(QUESTION)).not.toBeInTheDocument();

    await expect.element(page.getByRole("button", { name: "Play a quiz" })).not.toBeInTheDocument();
  });
});

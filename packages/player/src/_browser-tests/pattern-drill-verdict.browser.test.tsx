import { type MistakePatternView } from "@zoonk/core/language/patterns/pattern-contract";
import { LanguagePatternScreen } from "@zoonk/learn/language/pattern/language-pattern-screen";
import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { atViewport } from "../_test-utils/browser-viewport";
import { renderLearnScreen } from "../_test-utils/learn-screen";

const PHONE = { height: 844, width: 390 };

const LONG =
  "The rent adds $500 to the cost at every quantity, so Cost moves up to start at $2,500. Each lamp brings in $10 more than it costs, so it takes 250 lamps to cover that.";

function pattern(feedback: string): MistakePatternView {
  return {
    contrast: [],
    drill: [
      {
        answer: "since",
        feedback,
        options: ["for", "since", "during"],
        sentence: "I have lived here ___ 2019.",
        translation: "",
      },
    ],
    examples: [],
    id: crypto.randomUUID(),
    kind: "pattern",
    occurrences: 3,
    practiced: false,
    rule: "Since names when it started; for names how long.",
    title: "For and since",
  };
}

function bandBox() {
  const band = document.querySelector("[data-slot=bottom-bar-band]")?.firstElementChild;
  return band?.firstElementChild ?? null;
}

describe("a pattern drill's verdict on a phone at the largest text size", () => {
  it.each([
    { feedback: LONG, name: "a long explanation" },
    { feedback: `${LONG} ${LONG} ${LONG}`, name: "one three times as long" },
  ])(
    "keeps $name whole within half the screen, scrolling to its end over the main action",
    async ({ feedback }) => {
      document.documentElement.style.fontSize = "200%";

      try {
        await atViewport(PHONE, async () => {
          renderLearnScreen(
            <LanguagePatternScreen
              actions={{ dismiss: vi.fn(), practice: vi.fn() }}
              exitHref="/today"
              pattern={pattern(feedback)}
            />,
          );

          await page.getByRole("button", { name: /^Practice/u }).click();
          await page.getByRole("radio", { name: "for" }).click();
          await page.getByRole("button", { name: /^Check/u }).click();

          const verdict = page.getByRole("region", { name: "Answer feedback" });

          await expect.element(verdict.getByText("Not quite")).toBeInViewport();
          await expect.element(page.getByRole("button", { name: /^See result/u })).toBeInViewport();

          const box = bandBox();

          expect(box?.clientHeight).toBeLessThanOrEqual(PHONE.height / 2);
          expect(box?.scrollHeight).toBeGreaterThan(box?.clientHeight ?? 0);

          const overflow = () =>
            (box?.querySelector("[data-slot=verdict-reason]")?.getBoundingClientRect().bottom ??
              0) - (box?.getBoundingClientRect().bottom ?? 0);

          expect(overflow()).toBeGreaterThan(0);

          box?.scrollTo({ top: box.scrollHeight });

          await expect.poll(() => overflow()).toBeLessThanOrEqual(0);
          await expect.element(page.getByRole("button", { name: /^See result/u })).toBeInViewport();
        });
      } finally {
        document.documentElement.style.fontSize = "";
      }
    },
  );
});

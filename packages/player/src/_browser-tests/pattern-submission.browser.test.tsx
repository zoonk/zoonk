import { LanguagePatternScreen } from "@zoonk/learn/language/pattern/language-pattern-screen";
import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { renderLearnScreen } from "../_test-utils/learn-screen";

describe("pattern drill", () => {
  it("keeps the submitted pattern answers and request through a failed save and a return", async () => {
    const practice = vi.fn().mockResolvedValue(null);
    const id = crypto.randomUUID();

    const open = () =>
      renderLearnScreen(
        <LanguagePatternScreen
          actions={{ dismiss: vi.fn(), practice }}
          exitHref="/mistakes"
          pattern={{
            contrast: [],
            drill: [
              {
                answer: "is",
                feedback: "A single book takes is.",
                options: ["are", "is"],
                sentence: "The book ___ red.",
                translation: "",
              },
            ],
            examples: [],
            id,
            kind: "pattern",
            occurrences: 2,
            practiced: false,
            rule: "Use is with a singular noun.",
            title: "Singular nouns",
          }}
        />,
      );

    const first = open();
    await page.getByRole("button", { name: "Practice" }).click();
    const picked = page.getByRole("radio", { exact: true, name: "are" });
    await picked.click();
    await page.getByRole("button", { name: "Check" }).click();
    await page.getByRole("button", { name: "See result" }).click();
    const retry = page.getByRole("button", { name: "Try again" });

    await expect.element(retry).toBeVisible();

    first.unmount();
    open();

    await expect.element(picked).toBeChecked();

    await retry.click();

    await expect.poll(() => practice.mock.calls.length).toBe(2);
    expect(practice.mock.calls[1]).toStrictEqual(practice.mock.calls[0]);
    expect(practice.mock.calls[1]?.[0]).toMatchObject({ answers: ["are"] });
  });
});

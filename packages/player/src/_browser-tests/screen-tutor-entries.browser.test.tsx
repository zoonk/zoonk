import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { atViewport } from "../_test-utils/browser-viewport";
import { renderLearnScreen } from "../_test-utils/learn-screen";
import { TUTOR_ANSWER, stubTutorApi } from "../_test-utils/tutor-api";
import { buildTutor } from "../_test-utils/tutor-config";
import { AskTutorEntry, AskTutorScope } from "../questions/ask-tutor";

const PHONE = { height: 844, width: 390 };
const WIDE = { height: 900, width: 1440 };
const TARGET = { goalId: crypto.randomUUID(), kind: "subject" as const, subjectKey: "algebra" };
const QUESTION = "Why does the order of operations matter here?";

/** Two entries that a layout change swaps. */
function SwappedEntries({ tutor }: { tutor: ReturnType<typeof buildTutor> }) {
  return (
    <AskTutorScope target={TARGET} tutor={tutor}>
      <div className="contents min-[72rem]:hidden" data-testid="narrow">
        <AskTutorEntry />
      </div>
      <div className="hidden min-[72rem]:contents" data-testid="wide">
        <AskTutorEntry />
      </div>
      <button data-enter="" type="button">
        Continue
      </button>
    </AskTutorScope>
  );
}

const sheet = () => page.getByRole("dialog");

describe("a screen that places the tutor's entry twice", () => {
  it("opens the one conversation from either entry, whichever was opened first, when a layout change swaps them", async () => {
    stubTutorApi({});
    const tutor = buildTutor();

    await atViewport(WIDE, async () => {
      renderLearnScreen(<SwappedEntries tutor={tutor} />);

      await page.getByTestId("wide").getByRole("button").click();

      await expect.element(sheet().getByRole("textbox", { name: "Ask a question" })).toBeVisible();

      await sheet().getByRole("button", { name: "Close questions" }).click();

      await expect.element(sheet()).not.toBeInTheDocument();

      await expect.element(page.getByTestId("wide").getByRole("button")).toHaveFocus();

      await page.viewport(PHONE.width, PHONE.height);
      await page.getByTestId("narrow").getByRole("button").click();
      await sheet().getByRole("button", { name: "Close questions" }).click();

      await expect.element(sheet()).not.toBeInTheDocument();
      await expect.element(page.getByTestId("narrow").getByRole("button")).toHaveFocus();

      await page.getByTestId("narrow").getByRole("button").click();
      await sheet().getByRole("textbox", { name: "Ask a question" }).fill(QUESTION);
      await sheet().getByRole("button", { name: "Send" }).click();

      await expect.element(sheet().getByText(TUTOR_ANSWER)).toBeVisible();

      await page.viewport(WIDE.width, WIDE.height);
      await sheet().getByRole("button", { name: "Close questions" }).click();

      await expect.element(sheet()).not.toBeInTheDocument();

      await page.getByTestId("wide").getByRole("button").click();

      await expect.element(sheet().getByText(QUESTION)).toBeVisible();
      await expect.element(sheet().getByText(TUTOR_ANSWER)).toBeVisible();
    });
  });
});

import { type MockAnswerInput } from "@zoonk/core/exams/mocks/mock-answer-contract";
import { type MockView } from "@zoonk/core/exams/mocks/mock-contract";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { useMockDrafts } from "../../../learn/src/mock/use-mock-drafts";
import { render } from "../_test-utils/render";

const ITEM = "item-1";

const VIEW = {
  blockId: "block",
  current: {
    deadline: "2100-01-01T00:00:00.000Z",
    drafts: [],
    questions: [{ format: "numeric", itemId: ITEM }],
  },
} as unknown as MockView;

/** Like core's `saveMockAnswer`, refuses an answer older than the one it has. */
function createServer() {
  let stored: MockAnswerInput | null = null;

  return {
    graded: () => (stored?.answer && "text" in stored.answer ? stored.answer.text : null),
    save: async (input: MockAnswerInput) => {
      if ((input.edit?.order ?? 0) <= (stored?.edit?.order ?? -1)) {
        return false;
      }

      stored = input;
      return true;
    },
  };
}

function NumberBox({ save }: { save: (input: MockAnswerInput) => Promise<boolean> }) {
  const drafts = useMockDrafts({ onEnter: () => null, save, view: VIEW });
  const answer = drafts.drafts[ITEM]?.answer;

  return (
    <>
      <input
        aria-label="Answer"
        onChange={(event) => drafts.write(ITEM, { text: event.target.value })}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            drafts.answer(ITEM, { text: event.currentTarget.value }, false);
          }
        }}
        value={answer && "text" in answer ? answer.text : ""}
      />
      <output aria-label="Save">{drafts.saveStatus}</output>
    </>
  );
}

/** Longer than the pause that saves what's typed. */
const PAST_THE_TYPING_PAUSE_MS = 1800;

describe("a typed answer in a mock exam", () => {
  it("is graded as last typed after Enter saved an earlier one", async () => {
    const server = createServer();
    render(<NumberBox save={server.save} />);
    const box = page.getByRole("textbox", { name: "Answer" });

    await box.fill("12");
    await userEvent.keyboard("{Enter}");

    await expect.poll(server.graded).toBe("12");

    await new Promise((resolve) => {
      setTimeout(resolve, PAST_THE_TYPING_PAUSE_MS);
    });

    await expect.element(page.getByLabelText("Save")).toHaveTextContent("saved");

    await box.fill("123");

    await expect.poll(server.graded, { timeout: 2 * PAST_THE_TYPING_PAUSE_MS }).toBe("123");
  });
});

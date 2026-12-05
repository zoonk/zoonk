import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { openQuestionBlock, statementQuestion } from "../_test-utils/question-block";

const STATEMENT = [
  "This program keeps only the names with more than three scores:",
  "",
  "```python",
  "totals = {name: sum(scores) for name, scores in results.items() if len(scores) > 3 and name.isalpha()}",
  "print(totals)",
  "```",
].join("\n");

function openStatement() {
  openQuestionBlock({ question: statementQuestion(STATEMENT) });
}

describe("a true or false statement that holds a program", () => {
  it("scrolls the program and picks no answer", async () => {
    openStatement();

    const scroller = page.getByRole("group", { name: "Code" });

    await expect.element(scroller).toBeVisible();
    await expect.poll(() => scroller.element().getAttribute("tabindex")).toBe("0");

    await userEvent.click(scroller);
    await userEvent.keyboard("{End}");

    await expect.poll(() => scroller.element().scrollLeft).toBeGreaterThan(0);
    await expect.element(page.getByRole("radio", { name: "True" })).not.toBeChecked();
    await expect.element(page.getByRole("radio", { name: "False" })).not.toBeChecked();
  });
});

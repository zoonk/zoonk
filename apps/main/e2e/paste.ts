import { type Locator } from "@playwright/test";

export const LONG_NOTES_TITLE = "Interphase: G1, S and G2.";

/** A syllabus long enough that a paste of it becomes material instead of words. */
export const LONG_NOTES = [
  LONG_NOTES_TITLE,
  ...Array.from(
    { length: 24 },
    (_, index) => `Week ${index + 1}: mitosis, meiosis and the checkpoints that control them.`,
  ),
].join("\n");

/** What the learner's browser does on a paste: the page's own handler decides where it goes. */
export async function pasteInto(field: Locator, text: string) {
  await field.focus();

  await field.evaluate((element, pasted) => {
    const data = new DataTransfer();
    data.setData("text/plain", pasted);

    const event = new ClipboardEvent("paste", {
      bubbles: true,
      cancelable: true,
      clipboardData: data,
    });

    if (element.dispatchEvent(event) && element instanceof HTMLTextAreaElement) {
      element.setRangeText(pasted, element.selectionStart, element.selectionEnd, "end");

      element.dispatchEvent(
        new InputEvent("input", { bubbles: true, inputType: "insertFromPaste" }),
      );
    }
  }, text);
}

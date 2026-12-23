/** Writes words into a box as if typed, so the visitor can send them or change them first. */
export function fillField(field: HTMLInputElement | HTMLTextAreaElement, words: string) {
  field.value = words;
  field.dispatchEvent(new Event("input", { bubbles: true }));
}

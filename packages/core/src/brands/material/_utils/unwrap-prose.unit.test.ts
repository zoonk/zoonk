import { describe, expect, it } from "vitest";
import { unwrapProse } from "./unwrap-prose";

describe(unwrapProse, () => {
  it("joins a prompt that a page broke to fit its width", () => {
    expect(
      unwrapProse(
        "Create a website for a paint store called\nAmber Hall Paints. It should have a heading,\nand a contact form.\n\nUse amber.",
      ),
    ).toBe(
      "Create a website for a paint store called Amber Hall Paints. It should have a heading, and a contact form.\n\nUse amber.",
    );
  });

  it.each([
    "Email: ana@example.com\nMessage: a test, to see if the email arrives here.",
    "- Add a heading that says what the shop sells\n- Add the opening hours under it, in one line",
    "starter/\n├── backend/\n│   └── main.py is where every item of the shop is",
    "GET\nPOST",
    'const endpoint = "https://example.com/api/users"\nconst response = fetch(endpoint)',
  ])("keeps the lines of what isn't one", (text) => {
    expect(unwrapProse(text)).toBe(text);
  });
});

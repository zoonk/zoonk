import { describe, expect, it } from "vitest";
import { withoutDrawingRequests } from "./drawing-requests";

describe(withoutDrawingRequests, () => {
  it("leaves every picture's description and an activity's own prompt", () => {
    const picture = { alt: "A saddle", prompt: "One saddle on white" };

    expect(
      withoutDrawingRequests({
        fields: { picture },
        image: picture,
        options: [{ picture, text: "Raise it" }],
        prompt: "Name the parts",
      }),
    ).toStrictEqual({
      fields: { picture: { alt: picture.alt } },
      image: { alt: picture.alt },
      options: [{ picture: { alt: picture.alt }, text: "Raise it" }],
      prompt: "Name the parts",
    });
  });
});

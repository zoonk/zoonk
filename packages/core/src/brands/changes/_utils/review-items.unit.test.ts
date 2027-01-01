import { describe, expect, it } from "vitest";
import { type StoredChange } from "../../../content-fixes/contract";
import { toReviewItems } from "./review-items";

const NAMES = { onPage: new Set(), pictures: new Map(), screens: new Map(), titles: new Map() };

describe(toReviewItems, () => {
  it("says something changes when no line can show it, so nobody approves it unseen", () => {
    const change = {
      fields: [{ after: { enabled: true }, before: { enabled: false }, field: "newSetting" }],
      id: "site",
      model: "BrandSite",
      op: "set",
    } as unknown as StoredChange;

    expect(toReviewItems(change, NAMES as never)).toStrictEqual([{ kind: "unseen" }]);
  });

  it("tells apart two options with the same words, and shows what their pictures say", () => {
    const [first, second] = [
      "0a4f2f0e-1c1b-4d7e-9d51-6f3b8f0c2a11",
      "0a4f2f0e-1c1b-4d7e-9d51-6f3b8f0c2a12",
    ];

    const guess = (alt: string) => ({
      options: [
        { id: "a", isCorrect: true, picture: { alt, prompt: first }, text: "This one" },
        { id: "b", isCorrect: false, picture: { alt: "Unpaid", prompt: second }, text: "This one" },
      ],
      question: "Which is right?",
    });

    const pictures = new Map([first, second].map((url) => [url, { alt: null, url }]));

    const [item] = toReviewItems(
      {
        fields: [{ after: guess("Paid"), before: guess("Sent"), field: "content" }],
        id: "step",
        model: "Step",
        op: "set",
      } as never,
      { ...NAMES, pictures } as never,
    );

    expect(item).toMatchObject({
      optionPictures: [
        { after: { alt: "Paid", url: first }, before: { alt: "Sent", url: first }, index: 0 },
        { after: { alt: "Unpaid", url: second }, before: { alt: "Unpaid", url: second }, index: 1 },
      ],
    });
  });
});

import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import {
  numberedCheckContent,
  pictureCheckContent,
} from "@zoonk/testing/fixtures/playable-step-contents";
import { describe, expect, it } from "vitest";
import {
  findStepsSharingPicture,
  getOptionPictureRequests,
  getStepImageRequest,
} from "./step-image-request";

describe("sketch pictures", () => {
  it("draws the sketch reference against the question and checks its construction against the explanation", () => {
    const content = activityContentFixtures.sketch;

    expect(getOptionPictureRequests({ content, kind: "activity" })).toStrictEqual([
      { ...content.fields.reference, optionId: "reference", screenText: content.prompt },
      {
        ...content.fields.construction,
        optionId: "construction",
        screenText: content.check.explanation,
      },
    ]);
  });
});

const heart = activityContentFixtures.labeledDiagram;

describe(getStepImageRequest, () => {
  it("asks a labeled diagram for one picture numbered from its parts, in order", () => {
    expect(getStepImageRequest({ content: heart, kind: "activity" })).toMatchObject({
      alt: heart.fields.picture.alt,
      parts: ["right atrium", "left atrium", "right ventricle", "left ventricle", "aorta"],
      prompt: heart.fields.picture.prompt,
    });
  });

  it("asks an explanation for the numbered picture of the diagram it shows to explore", () => {
    const explanation = {
      explore: { fields: heart.fields, template: "labeledDiagram" },
      text: "The heart has four chambers.",
    };

    expect(getStepImageRequest({ content: explanation, kind: "explanation" })?.parts).toHaveLength(
      5,
    );
  });

  it("keeps a question's numbered parts, and no numbers on a picture that has none", () => {
    const plain = { ...numberedCheckContent, image: { alt: "A flower", prompt: "A flower" } };

    expect(
      getStepImageRequest({ content: numberedCheckContent, kind: "check" })?.parts,
    ).toStrictEqual(["petal", "stigma", "ovary"]);

    expect(getStepImageRequest({ content: plain, kind: "check" })?.parts).toBeNull();
  });
});

describe(getOptionPictureRequests, () => {
  it("asks for one picture per option, each with the question as its screen text", () => {
    const requests = getOptionPictureRequests({ content: pictureCheckContent, kind: "check" });

    expect(requests.map((request) => request.optionId)).toStrictEqual([
      "gothic",
      "romanesque",
      "baroque",
    ]);

    expect(requests.every((request) => request.screenText === "Which doorway is Gothic?")).toBe(
      true,
    );
  });
});

describe(findStepsSharingPicture, () => {
  it("finds the steps asking for the same picture, prompt, alt and parts alike, and none without one", () => {
    const flower = { ...numberedCheckContent, image: { alt: "A flower", prompt: "A flower" } };
    const asked = { content: flower, id: "first", kind: "check" as const };
    const otherAlt = { ...flower, image: { alt: "A wilted flower", prompt: "A flower" } };
    const none = { content: { ...flower, image: null }, id: "none", kind: "check" as const };

    const steps = [
      asked,
      {
        content: { ...flower, question: "What does the flower show?" },
        id: "again",
        kind: "check" as const,
      },
      { content: numberedCheckContent, id: "numbered", kind: "check" as const },
      { content: otherAlt, id: "other alt", kind: "check" as const },
      none,
    ];

    expect(findStepsSharingPicture({ step: asked, steps }).map((step) => step.id)).toStrictEqual([
      "first",
      "again",
    ]);

    expect(findStepsSharingPicture({ step: none, steps })).toStrictEqual([]);
  });
});

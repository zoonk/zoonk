import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { toStepMarks } from "./step-marks";

const icon = { smallUrl: "https://example.com/icon-96.webp", url: "https://example.com/icon.webp" };

describe(toStepMarks, () => {
  const [dnaId, copierId] = [randomUUID(), randomUUID()];
  const copier = { ...icon, url: "https://example.com/copier.webp" };

  const icons = new Map([
    [dnaId, icon],
    [copierId, copier],
  ]);

  const ideas = [{ iconId: dnaId }, { iconId: null }];
  const saved = { example: null, iconPending: false, ideaIndex: 0, underline: null };

  it("drops an idea past the lesson's map", () => {
    expect(
      toStepMarks({ icons, ideas, saved: { ...saved, iconId: dnaId, ideaIndex: 2 } }),
    ).toStrictEqual({ example: null, icon, ideaIndex: null, underline: null });
  });
});

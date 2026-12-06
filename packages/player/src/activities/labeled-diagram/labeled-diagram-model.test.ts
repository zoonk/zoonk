import { describe, expect, it } from "vitest";
import {
  assignmentAnswer,
  diagramMixUps,
  diagramSlots,
  placeName,
  removeName,
  unplacedNames,
} from "./labeled-diagram-model";

const slots = diagramSlots([
  { label: "Aorta" },
  { label: "Right atrium" },
  { label: "Left atrium" },
  { label: "Left ventricle" },
]);

describe(placeName, () => {
  it("moves a name that was already on another spot", () => {
    const placements = placeName({ key: "2", name: "Aorta", placements: { "1": "Aorta" } });

    expect(placements).toStrictEqual({ "2": "Aorta" });
  });

  it("replaces the name on the spot, sending the old one back to the bank", () => {
    const placements = placeName({ key: "1", name: "Valve", placements: { "1": "Aorta" } });

    expect(placements).toStrictEqual({ "1": "Valve" });

    expect(unplacedNames(["Aorta", "Valve", "Septum"], placements)).toStrictEqual([
      "Aorta",
      "Septum",
    ]);
  });
});

describe(assignmentAnswer, () => {
  it("answers only when every spot has a name", () => {
    const partial = { "1": "Aorta", "2": "Right atrium" };

    expect(assignmentAnswer(slots, partial)).toBeNull();

    const full = { ...partial, "3": "Left atrium", "4": "Left ventricle" };

    expect(assignmentAnswer(slots, full)).toStrictEqual({ kind: "assignment", pairs: full });
    expect(assignmentAnswer(slots, removeName(full, "4"))).toBeNull();
  });
});

describe(diagramMixUps, () => {
  const fields = {
    mixUps: [{ feedback: "It faces you.", labels: ["Right atrium", "Left atrium"] }],
    parts: [
      { label: "Aorta" },
      { label: "Right atrium" },
      { label: "Left atrium" },
      { label: "Left ventricle" },
    ],
  };

  const mixUpsFor = (pairs: Record<string, string>) =>
    diagramMixUps({ answer: { kind: "assignment", pairs }, fields }).map((mixUp) => ({
      feedback: mixUp.feedback,
      placed: mixUp.placed,
      spot: mixUp.slot.label,
    }));

  it("gives the feedback for exactly the mix-up the learner made", () => {
    expect(mixUpsFor({ "1": "Aorta", "2": "Left atrium", "3": "Right atrium" })).toStrictEqual([
      { feedback: "It faces you.", placed: "Left atrium", spot: "Right atrium" },
      { feedback: "It faces you.", placed: "Right atrium", spot: "Left atrium" },
    ]);

    expect(mixUpsFor({ "2": "Aorta" })).toStrictEqual([]);
    expect(mixUpsFor({ "2": "Right atrium" })).toStrictEqual([]);
    expect(diagramMixUps({ answer: null, fields })).toStrictEqual([]);
  });
});

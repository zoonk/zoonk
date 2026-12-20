import { activityStep } from "@zoonk/player/preview/preview-steps";
import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { type StoreExamples } from "./store-examples";

export function earthStep({ earth: sample }: StoreExamples) {
  const alt = sample.title;

  const content = {
    check: { explanation: sample.labels.slice(0, 3).join(" → "), kind: "interaction" },
    fields: {
      distractors: [sample.labels[3]],
      mixUps: [],
      parts: sample.labels.slice(0, 3).map((label) => ({ label, part: label.toLowerCase() })),
      picture: { alt, prompt: alt },
    },
    prompt: sample.prompt,
    template: "labeledDiagram",
  };

  return activityStep({
    content,
    id: "earth",
    image: { alt, height: 760, id: "earth", url: "/marketing/store/earth.svg", width: 1024 },
  });
}

export function musicStep({ music }: StoreExamples) {
  const content = structuredClone(activityContentFixtures.keyboardFretboard);
  content.prompt = music.prompt;
  content.check.explanation = music.explanation;
  content.fields.instruments = ["piano"];

  return activityStep({ content, id: "music" });
}

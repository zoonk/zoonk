import { activityStep } from "@zoonk/player/preview/preview-steps";
import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import samples from "../../../store/preview/samples.json" with { type: "json" };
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

export function balanceStep(locale: keyof typeof samples) {
  const t = samples[locale];
  const balance = structuredClone(activityContentFixtures.balance);
  balance.prompt = t.remove;
  Object.assign(balance.check, { explanation: t.explain, question: t.weight });
  balance.fields.hints = [{ hint: t.remove, move: "−x" }];

  for (const object of balance.fields.objects) {
    if (object.symbol === "x") {
      object.label = "x";
    }
  }

  for (const [i, step] of balance.fields.steps.entries()) {
    step.move = ["−2x", "−1 kg", "÷2"][i] ?? step.move;
  }

  return activityStep({ content: balance });
}

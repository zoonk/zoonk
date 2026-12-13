import { type TaskProvenance } from "@zoonk/ai/provenance/task-provenance";
import { describe, expect, it } from "vitest";
import { writeItemsWithDrawings } from "./item-drawings";

const provenance = { model: "openai/gpt-6.1-terra", runId: "first" } as TaskProvenance;

const question = {
  acceptedAnswers: ["chloride"],
  context: null,
  difficulty: "medium" as const,
  format: "typed" as const,
  image: null,
  keyPoints: ["Names chloride."],
  question: "Which ion has charge -1?",
  sampleAnswer: "Chloride",
  visual: null,
};

const requests = [{ kind: "chart" as const, reading: "The busiest month" }];
const unavailable = new Error("Provider unavailable");

describe(writeItemsWithDrawings, () => {
  it("keeps the first call's questions when its drawing fails", async () => {
    await expect(
      writeItemsWithDrawings({
        first: { items: [question], provenance, requests },
        writeDrawing: () => Promise.reject(unavailable),
      }),
    ).resolves.toStrictEqual({ items: [question], provenance });
  });

  it("fails the write when its drawings fail and it wrote nothing else", async () => {
    await expect(
      writeItemsWithDrawings({
        first: { items: [], provenance, requests },
        writeDrawing: () => Promise.reject(unavailable),
      }),
    ).rejects.toBe(unavailable);
  });
});

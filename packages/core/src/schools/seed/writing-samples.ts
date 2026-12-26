import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { writtenTaskSchema } from "@zoonk/ai/tasks/schools/writing-task-schema";
import { z } from "zod";

const FILE = resolve(import.meta.dirname, "../../../fixtures/writing-tasks.json");

/** The shelf's texts have another place in every database, so these name them by their title. */
const textSchema = z.union([
  z.object({ from: z.literal("shelf"), title: z.string() }).strict(),
  z.object({ from: z.literal("ours"), text: z.string(), title: z.string() }),
]);

const samplesSchema = z.array(
  z.object({
    code: z.string(),
    curriculum: z.string(),
    language: z.string(),
    stage: z.enum(["children", "youngTeens"]).nullable(),
    written: writtenTaskSchema.extend({ texts: z.array(textSchema) }),
  }),
);

export type WritingSample = z.output<typeof samplesSchema>[number];

/** Something to write for one Brazilian code and one American, by hand, in the shape its writer answers in. */
export async function readWritingSamples(): Promise<WritingSample[]> {
  return samplesSchema.parse(JSON.parse(await readFile(FILE, "utf8")));
}

/** The writer's own answer, given the shelf it picked from. */
export function toWrittenTask({
  sample: { written },
  shelf,
}: {
  sample: WritingSample;
  shelf: readonly { title: string }[];
}): z.output<typeof writtenTaskSchema> {
  return {
    ...written,
    texts: written.texts.map((text) =>
      text.from === "ours"
        ? text
        : {
            from: "shelf" as const,
            number: shelf.findIndex(({ title }) => title === text.title) + 1,
          },
    ),
  };
}

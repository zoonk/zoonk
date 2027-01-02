import "server-only";
import { finishTask } from "../../library/official-units/writing-task";
import { readSharedLibrary } from "../access/shared-library";
import { storeWritingTask } from "../library/store-writing-task";
import { type WritingSample, readWritingSamples, toWrittenTask } from "./writing-samples";

async function seedTask(sample: WritingSample): Promise<void> {
  const { code, curriculum, language, stage } = sample;

  const { itemId, shelf } = await readSharedLibrary(async (db) => {
    const item = await db.query.curriculumItems.findFirst({
      columns: { id: true },
      where: { code, framework: { publisherId: curriculum } },
    });

    return {
      itemId: item?.id,
      shelf: await db.query.readingTexts.findMany({
        columns: { author: true, id: true, source: true, text: true, title: true },
        where: { language },
      }),
    };
  });

  // Whoever has a list of their own, such as an older sample, keeps it, and it may not have the item.
  if (!itemId) {
    return;
  }

  await storeWritingTask({
    itemId,
    task: finishTask({
      draft: { models: ["by hand"], written: toWrittenTask({ sample, shelf }) },
      findings: [],
      fixes: 0,
      input: { shelf, unit: { language, stage } },
    }),
  });
}

/** Something to write for one Brazilian code and one American, ready to give. */
export async function seedWritingTasks(): Promise<void> {
  const samples = await readWritingSamples();
  await Promise.all(samples.map((sample) => seedTask(sample)));
}

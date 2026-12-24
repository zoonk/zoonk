import "server-only";
import { finishTask } from "../../library/official-units/writing-task";
import { readSharedLibrary } from "../access/shared-library";
import { storeWritingTask } from "../library/store-writing-task";
import { listTextsFor } from "../reading/reading-texts";
import { getStageAge } from "../work/old-enough";
import { type WritingSample, readWritingSamples, toWrittenTask } from "./writing-samples";

async function seedTask(sample: WritingSample): Promise<void> {
  const { code, curriculum, language, stage } = sample;

  const { id: itemId } = await readSharedLibrary((db) =>
    db.curriculumItem.findFirstOrThrow({
      select: { id: true },
      where: { code, framework: { publisherId: curriculum } },
    }),
  );

  const shelf = await listTextsFor({ age: getStageAge(stage), languages: [language] });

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

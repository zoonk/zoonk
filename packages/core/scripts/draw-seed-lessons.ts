import { readdirSync } from "node:fs";
import { closeDatabase, db } from "@zoonk/db";
import { writeLessonPictures } from "@zoonk/db/seed";
import { namedPictures } from "../src/library/drawings/assemble-drawn-lesson";
import { readWords } from "../src/library/drawings/make-drawn-lesson";
import { remakeDrawnLesson } from "../src/library/drawings/remake-drawn-lesson";
import {
  DRAWN_LESSONS,
  readDrawnLesson,
  saveDrawnLesson,
} from "../src/teams/seed/drawn-lesson-file";

/**
 * Lays the sample companies' lessons out again from their programs and words, with no model. Run it after changing one,
 * or the code that packs a drawing. A picture it names has its files in Main (`public/lesson-icons`), which has to be
 * running.
 */
async function draw(key: string): Promise<string[]> {
  const { made: _made, ...file } = readDrawnLesson(key);
  const from = { ending: "endings", language: file.language, program: file.program } as const;
  const { drawing: recorded, lesson } = await readWords({ answer: file.words, ...from });

  if (recorded && lesson) {
    await writeLessonPictures({ db, named: namedPictures({ lesson, recorded }) });
  }

  const { made, problems } = await remakeDrawnLesson({
    ...from,
    parts: file.parts,
    words: file.words,
  });

  if (!made) {
    throw new Error(`${key}: ${problems.broken.join("; ")}`);
  }

  const { book, icons, id } = made.drawing;
  const names = new Map(Object.entries(icons).map(([name, iconId]) => [iconId, name]));

  const summary = {
    ...made.summary,
    ideas: made.summary.ideas.map(({ iconId, ...idea }) => ({
      ...idea,
      ...(iconId && { icon: names.get(iconId) }),
    })),
  };

  saveDrawnLesson(key, {
    ...file,
    drawingId: id,
    made: { book, icons: Object.keys(icons).toSorted(), screens: made.screens, summary },
  });

  return [...problems.found, ...problems.weak];
}

for (const name of readdirSync(DRAWN_LESSONS).filter((file) => file.endsWith(".json"))) {
  const key = name.replace(".json", "");
  // oxlint-disable-next-line no-await-in-loop -- One browser at a time.
  const found = await draw(key);
  process.stdout.write(`${key}${found.length > 0 ? `: ${found.join("; ")}` : ""}\n`);
}

await closeDatabase();

import "server-only";
import { db } from "@zoonk/db";
import { removeCodeFences } from "@zoonk/utils/code-fence";
import { toSearchWords } from "@zoonk/utils/search-words";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { cacheLife, cacheTag } from "next/cache";
import { siteTag } from "../../cache/tags";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { readScreenTexts } from "../changes/_utils/screen-lines";
import { listCompanyCourses } from "./company-courses";
import { listCourseLessons } from "./course-lessons";
import { type LessonWords } from "./lesson-words-contract";

const TABLE_RULE = /^[\s|:-]+$/u;

/** A row of a table is its cells, told apart. */
const toCells = (line: string) =>
  line
    .split(/(?<!\\)\|/u)
    .map((cell) => cell.trim())
    .filter(Boolean)
    .join(" · ");

/** A text's own lines, without its code, each as every device reads it. */
const toLines = (text: string): string[] =>
  removeCodeFences(text)
    .split("\n")
    .filter((line) => !TABLE_RULE.test(line))
    .map((line) => toPlainLine(toCells(line)).replaceAll(/\s+/gu, " ").trim())
    .filter(Boolean);

const toWords = (texts: readonly string[]) => new Set(texts.flatMap((text) => toSearchWords(text)));

/**
 * What each lesson of a page says. A page never waits for it: a long one is far more to read than
 * its titles, so a device asks once someone searches.
 */
export async function listLessonWords(page: {
  language: string;
  organizationId: string;
}): Promise<LessonWords[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(siteTag(page.organizationId));

  const courses = await listCompanyCourses(page);
  const ids = courses.flatMap((course) => listCourseLessons(course).map(({ id }) => id));

  const steps = await db.query.steps.findMany({
    columns: { content: true, lessonId: true },
    orderBy: { position: "asc" },
    where: { ...CURRENT_STEPS, lessonId: { in: ids } },
  });

  const said = Map.groupBy(steps, ({ lessonId }) => lessonId);

  return ids.map((id) => {
    const texts = (said.get(id) ?? []).flatMap(({ content }) => readScreenTexts(content));
    const lines = [...new Set(texts.flatMap((text) => toLines(text)))];
    const words = toWords(lines);

    return {
      code: [...toWords(texts).difference(words)].join(" "),
      id,
      lines,
      words: [...words].join(" "),
    };
  });
}

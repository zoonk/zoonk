import { findNamedClasses } from "@zoonk/core/schools/ask/find-classes";
import { findDay } from "@zoonk/core/schools/ask/find-day";
import { findTasks } from "@zoonk/core/schools/ask/find-tasks";
import { type SearchClass } from "@zoonk/core/schools/ask/open-search";
import { readTyped } from "@zoonk/core/schools/ask/read-typed";
import { toWords } from "@zoonk/core/schools/ask/words";
import { type ClassTask } from "./use-class-tasks";

export type PlanSaid = {
  /** The classes it names. None when it says no class. */
  classIds: string[];
  day: string | undefined;
  /** What to teach, without the words around it. */
  topic: string;
};

/** "Plan fractions for 7B on Tuesday": what, for whom and when. Null for any other sentence. */
export function readPlanSaid({
  classes,
  classTasks,
  locale,
  smallWords,
  text,
  today,
}: {
  classes: readonly SearchClass[];
  classTasks: readonly ClassTask[];
  locale: string;
  /** "for", "on" and "about", in this language. */
  smallWords: string;
  text: string;
  today: string;
}): PlanSaid | null {
  const typed = readTyped(text);
  const named = findNamedClasses({ classes, words: typed.words });
  const [likeliest] = findTasks({ tasks: classTasks, typed, without: named.used });

  if (likeliest?.task.id !== "plan") {
    return null;
  }

  const day = findDay({ isAhead: true, locale, today, without: named.used, words: typed.words });

  const used = new Set([...named.used, ...likeliest.used, ...(day?.used ?? [])]);
  const small = new Set(toWords(smallWords));
  const topic = typed.words.filter((word, at) => !used.has(at) && !small.has(word)).join(" ");
  return topic ? { classIds: named.classes.map(({ id }) => id), day: day?.day, topic } : null;
}

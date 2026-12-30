import "server-only";
import { getLocaleExampleSet } from "@/lib/public/examples/locale-example-sets";
import { type StageRow } from "@zoonk/learn/stages/stage-rows";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { toPicture } from "./demo-plan-story";

/** Each of the course's chapters by its drawing, in order. */
const PICTURES = ["heater", "flashlight", "staircase", "speedometer", "die"] as const;

const LESSONS = 3;

/** Three stages and the fight after them are won, and one lesson of the next stage is done. */
const HERE = 3;

/** The course about light as someone partway through it sees it on All stages. */
export async function getPathStages(): Promise<StageRow[]> {
  const { topic } = getLocaleExampleSet(await getAppLocale());

  return topic.chapters.map((title, index): StageRow => {
    const isDone = index < HERE;

    return {
      closer: index === HERE - 1 ? { kind: "trickster", planItemId: null, state: "done" } : null,
      id: index + 1,
      lastNumber: index + 1,
      lessonsDone: isDone ? LESSONS : Number(index === HERE),
      lessonsTotal: LESSONS,
      number: index + 1,
      picture: toPicture(PICTURES[index]),
      state: index === HERE ? "current" : (isDone && "done") || "todo",
      subject: null,
      title,
    };
  });
}

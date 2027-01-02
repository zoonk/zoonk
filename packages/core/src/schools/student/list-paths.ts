import { type LessonIcon } from "../../library/icons/lesson-icon-contract";
import { type DayItem } from "./day-contract";
import { type MyWork } from "./list-my-work";

type Given = MyWork["work"][number];

/** What a path is for, by skill. */
export type PathGoals = ReadonlyMap<string, { name: string; picture: LessonIcon | null }>;

/** Each path with something left to do, as one thing that opens its next activity. The oldest comes first. */
export function listPaths({
  mine: { work },
  show,
  skills,
}: {
  mine: Pick<MyWork, "work">;
  show: (given: readonly Given[]) => DayItem[];
  skills: PathGoals;
}): DayItem[] {
  const onPaths = work.filter(({ path }) => path !== null);

  return [...Map.groupBy(onPaths, ({ path }) => path?.id)].flatMap(([id = "", own]) => {
    const inOrder = own.toSorted((a, b) => (a.path?.position ?? 0) - (b.path?.position ?? 0));
    const next = inOrder.find(({ isDone }) => !isDone);
    const goal = skills.get(next?.path?.goalSkillId ?? "");

    return show(next ? [next] : []).map((item) => ({
      ...item,
      key: id,
      path: { done: own.filter(({ isDone }) => isDone).length, of: own.length },
      picture: goal?.picture ?? item.picture,
      title: goal?.name ?? item.title,
    }));
  });
}

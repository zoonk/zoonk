import { type ExamOrder } from "./exam-order";
import { type PathItem } from "./path-item";
import { getSteerFactor } from "./skill-order";

export type ChapterLesson = Pick<
  PathItem,
  "chapterId" | "key" | "lessons" | "skillId" | "status"
> & { courseLevel?: number; round: number };

/** A learn goal made of subjects that don't build on each other: a set of lessons of each in turn. */
type Mixed = {
  kind: "mixed";
  skills: readonly { focused: boolean; reduced: boolean; skillId: string; subject: string }[];
};

/** How a path that follows its courses takes its chapters. */
export type CourseOrder =
  | Mixed
  /** `plays`: an instrument's path, whose stages each end with a set to play instead of a fight. */
  | { kind: "learn" | "explain" | "language"; plays?: boolean };

export type ChapterOrder = CourseOrder | ExamOrder;

export function chapterKey(item: Pick<ChapterLesson, "chapterId" | "skillId" | "key">) {
  if (item.chapterId) {
    return `chapter:${item.chapterId}`;
  }

  return item.skillId ? `skill:${item.skillId}` : item.key;
}

type Turn = { area: string; focused: boolean; size: number; weight: number };

function languageTurn(items: readonly ChapterLesson[]): Turn {
  const first = items[0];

  return { area: first?.skillId ?? first?.key ?? "", focused: false, size: 1, weight: 1 };
}

function mixedTurn({ skills }: Mixed) {
  const bySkill = new Map(skills.map((skill) => [skill.skillId, skill]));

  return (items: readonly ChapterLesson[]): Turn => {
    const [skill] = items.flatMap((item) => bySkill.get(item.skillId ?? "") ?? []);

    return {
      area: skill?.subject ?? "",
      focused: skill?.focused ?? false,
      // A skipped set takes its subject's turn, or skipping a subject would bring it back sooner.
      size: Number(items.some((item) => item.status !== "testedOut")),
      weight: getSteerFactor(skill ?? {}),
    };
  };
}

export function chapterTurns(order: CourseOrder) {
  const turn = order.kind === "mixed" ? mixedTurn(order) : languageTurn;
  const credit = new Map<string, number>();

  return <Item extends ChapterLesson>({
    preferred,
    ready,
  }: {
    preferred?: string | null;
    ready: Item[][];
  }) => {
    const first = preferred
      ? ready.find((items) => items[0] && chapterKey(items[0]) === preferred)
      : undefined;

    if (order.kind === "learn" || order.kind === "explain") {
      return first ?? ready[0];
    }

    const choices = ready.map((items) => ({ items, ...turn(items) }));
    const areas = Map.groupBy(choices, (choice) => choice.area);
    const openingTurn = credit.size === 0;

    const turns = new Set([...credit.keys(), ...areas.keys()]);
    const heads = [...turns].flatMap((area) => areas.get(area)?.slice(0, 1) ?? []);
    const total = heads.reduce((sum, head) => sum + head.weight, 0);
    const forecast = heads.reduce((sum, head) => sum + head.size, 0) / heads.length;
    const share = (entry: Turn) => (total > 0 ? entry.weight / total : 0);
    const due = (entry: Turn) => (credit.get(entry.area) ?? 0) + forecast * share(entry);
    const opening = heads.find((head) => head.focused) ?? heads[0];

    const chosen =
      choices.find((choice) => choice.items === first) ??
      (openingTurn ? opening : heads.reduce((best, head) => (due(head) > due(best) ? head : best)));

    // A chapter the learner knew before starting it takes no subject's turn.
    if (chosen && chosen.size > 0 && total > 0) {
      for (const head of heads) {
        credit.set(head.area, (credit.get(head.area) ?? 0) + chosen.size * share(head));
      }

      credit.set(chosen.area, (credit.get(chosen.area) ?? 0) - chosen.size);
    }

    return chosen?.items;
  };
}

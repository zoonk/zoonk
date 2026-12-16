import { countLessonProgress } from "../_utils/work-progress";
import { averageWeight } from "./area-shares";
import { getSkillArea } from "./graph-areas";
import { type PathItem } from "./path-item";
import { type PlanGraph } from "./plan-state";
import { getSteerFactor } from "./skill-order";

export type ChapterLesson = Pick<
  PathItem,
  "chapterId" | "key" | "lessons" | "skillId" | "status"
> & { courseLevel?: number; round: number };

type Exam = {
  kind: "exam";
  graph: PlanGraph;
  skills: readonly {
    area: string;
    beyondNotice: boolean;
    focused: boolean;
    reduced: boolean;
    skillId: string;
  }[];
};

export type ChapterOrder = Exam | { kind: "learn" | "explain" | "language" };

export function chapterKey(item: Pick<ChapterLesson, "chapterId" | "skillId" | "key">) {
  if (item.chapterId) {
    return `chapter:${item.chapterId}`;
  }

  return item.skillId ? `skill:${item.skillId}` : item.key;
}

type Turn = { area: string; extra: boolean; focused: boolean; size: number; weight: number };

function examTurn({ graph, skills }: Exam) {
  const areas = Map.groupBy(graph.skills, (skill) => getSkillArea({ graph, skill }));
  const weights = new Map([...areas].map(([area, own]) => [area, averageWeight(own)]));
  const ranked = new Map(skills.map((skill) => [skill.skillId, skill]));

  const bySkill = new Map(
    graph.skills.map((skill) => [skill.skillId, getSkillArea({ graph, skill })]),
  );

  return (items: readonly ChapterLesson[]): Turn => {
    const id = items[0]?.skillId ?? "";
    const skill = ranked.get(id);
    const area = skill?.area ?? bySkill.get(id) ?? "";

    return {
      area,
      extra: Boolean(skill?.beyondNotice && !skill.focused),
      focused: skill?.focused ?? false,
      size: countLessonProgress(items).total,
      weight: (weights.get(area) ?? 1) * getSteerFactor(skill ?? {}),
    };
  };
}

function languageTurn(items: readonly ChapterLesson[]): Turn {
  const first = items[0];

  return {
    area: first?.skillId ?? first?.key ?? "",
    extra: false,
    focused: false,
    size: 1,
    weight: 1,
  };
}

export function chapterTurns(order: ChapterOrder) {
  const turn = order.kind === "exam" ? examTurn(order) : languageTurn;
  const credit = new Map<string, number>();

  return <Item extends ChapterLesson>({
    ready,
    preferred,
  }: {
    ready: Item[][];
    preferred?: string | null;
  }) => {
    const first = preferred
      ? ready.find((items) => items[0] && chapterKey(items[0]) === preferred)
      : undefined;

    if (order.kind !== "exam" && order.kind !== "language") {
      return first ?? ready[0];
    }

    const choices = ready.map((items) => ({ items, ...turn(items) }));
    const listed = choices.filter((choice) => !choice.extra);
    const available = listed.length > 0 && !first ? listed : choices;
    const areas = Map.groupBy(available, (choice) => choice.area);
    const openingTurn = credit.size === 0;

    for (const area of areas.keys()) {
      if (!credit.has(area)) {
        credit.set(area, 0);
      }
    }

    const heads = [...credit.keys()].flatMap((area) => areas.get(area)?.slice(0, 1) ?? []);
    const total = heads.reduce((sum, head) => sum + head.weight, 0);
    const forecast = heads.reduce((sum, head) => sum + head.size, 0) / heads.length;
    const share = (entry: Turn) => (total > 0 ? entry.weight / total : 0);
    const due = (entry: Turn) => (credit.get(entry.area) ?? 0) + forecast * share(entry);
    const opening = heads.find((head) => head.focused) ?? heads[0];

    const chosen =
      choices.find((choice) => choice.items === first) ??
      (openingTurn ? opening : heads.reduce((best, head) => (due(head) > due(best) ? head : best)));

    if (chosen && total > 0) {
      for (const head of heads) {
        credit.set(head.area, (credit.get(head.area) ?? 0) + chosen.size * share(head));
      }

      credit.set(chosen.area, (credit.get(chosen.area) ?? 0) - chosen.size);
    }

    return chosen?.items;
  };
}

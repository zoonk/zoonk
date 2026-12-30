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

/** A learn goal made of subjects that don't build on each other: a set of lessons of each in turn. */
type Mixed = {
  kind: "mixed";
  skills: readonly { focused: boolean; reduced: boolean; skillId: string; subject: string }[];
};

export type ChapterOrder =
  | Exam
  | Mixed
  /** `plays`: an instrument's path, whose stages each end with a set to play instead of a fight. */
  | { kind: "learn" | "explain" | "language"; plays?: boolean };

export function chapterKey(item: Pick<ChapterLesson, "chapterId" | "skillId" | "key">) {
  if (item.chapterId) {
    return `chapter:${item.chapterId}`;
  }

  return item.skillId ? `skill:${item.skillId}` : item.key;
}

type Turn = { area: string; extra: boolean; focused: boolean; size: number; weight: number };

function examTurn({ graph, skills }: Exam) {
  const areas = Map.groupBy(graph.skills, (skill) => getSkillArea(skill));
  const weights = new Map([...areas].map(([area, own]) => [area, averageWeight(own)]));
  const ranked = new Map(skills.map((skill) => [skill.skillId, skill]));

  const bySkill = new Map(graph.skills.map((skill) => [skill.skillId, getSkillArea(skill)]));

  return (items: readonly ChapterLesson[]): Turn => {
    const id = items[0]?.skillId ?? "";
    const skill = ranked.get(id);
    const area = skill?.area ?? bySkill.get(id) ?? "";
    const { known, total } = countLessonProgress(items);

    return {
      area,
      extra: Boolean(skill?.beyondNotice && !skill.focused),
      focused: skill?.focused ?? false,
      size: total - known,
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

type Choice<Item> = Turn & { items: Item[] };

/**
 * A subject with nothing open yet, such as an essay that builds on reading, gives its turns to the
 * chapter that opens it, so what the exam weighs most never waits behind lighter subjects. The
 * chapter then goes first in its own subject too.
 */
function lendTurns<Item extends ChapterLesson>({
  choices,
  findOpener,
  toTurn,
  waiting,
}: {
  choices: Choice<Item>[];
  findOpener: (items: readonly Item[]) => Item[] | undefined;
  toTurn: (items: readonly Item[]) => Turn;
  waiting: readonly Item[][];
}): Choice<Item>[] {
  const open = new Set(choices.map((choice) => choice.area));
  const lent = new Map<Item[], number>();

  for (const items of waiting) {
    const { area, extra, weight } = toTurn(items);
    const opener = extra || open.has(area) ? undefined : findOpener(items);

    if (opener) {
      open.add(area);
      lent.set(opener, (lent.get(opener) ?? 0) + weight);
    }
  }

  return choices
    .map((choice) => ({ ...choice, weight: choice.weight + (lent.get(choice.items) ?? 0) }))
    .toSorted((a, b) => Number(lent.has(b.items)) - Number(lent.has(a.items)));
}

function mixedTurn({ skills }: Mixed) {
  const bySkill = new Map(skills.map((skill) => [skill.skillId, skill]));

  return (items: readonly ChapterLesson[]): Turn => {
    const [skill] = items.flatMap((item) => bySkill.get(item.skillId ?? "") ?? []);

    return {
      area: skill?.subject ?? "",
      extra: false,
      focused: skill?.focused ?? false,
      // A skipped set takes its subject's turn, or skipping a subject would bring it back sooner.
      size: Number(items.some((item) => item.status !== "testedOut")),
      weight: getSteerFactor(skill ?? {}),
    };
  };
}

function getTurn(order: ChapterOrder) {
  if (order.kind === "exam") {
    return examTurn(order);
  }

  return order.kind === "mixed" ? mixedTurn(order) : languageTurn;
}

export function chapterTurns(order: ChapterOrder) {
  const turn = getTurn(order);
  const credit = new Map<string, number>();

  return <Item extends ChapterLesson>({
    findOpener,
    ready,
    preferred,
    waiting,
  }: {
    /** The open chapter that one still waiting leads back to. */
    findOpener: (items: readonly Item[]) => Item[] | undefined;
    ready: Item[][];
    preferred?: string | null;
    waiting: readonly Item[][];
  }) => {
    const first = preferred
      ? ready.find((items) => items[0] && chapterKey(items[0]) === preferred)
      : undefined;

    if (order.kind === "learn" || order.kind === "explain") {
      return first ?? ready[0];
    }

    const open = ready.map((items) => ({ items, ...turn(items) }));

    const choices =
      order.kind === "exam"
        ? lendTurns({ choices: open, findOpener, toTurn: turn, waiting })
        : open;

    const listed = choices.filter((choice) => !choice.extra);
    const available = listed.length > 0 && !first ? listed : choices;
    const areas = Map.groupBy(available, (choice) => choice.area);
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

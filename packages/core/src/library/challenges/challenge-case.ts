import { type WrittenChallengeCase } from "@zoonk/ai/tasks/challenge/challenge-schema";
import { seededShuffle } from "@zoonk/utils/seeded-random";
import { getCaseProgress } from "../simulations/chapter-case-run";
import { CASE_METER_MAX } from "../simulations/chapter-case-situation";
import {
  type ChapterCase,
  type ChapterCaseBeat,
  type ChapterCaseMeter,
  type ChapterCaseMove,
  type ChapterCasePanel,
} from "../steps/contract/chapter-case-content";
import {
  type SituationChoice,
  type SituationOperation,
} from "../steps/contract/simulation-content";

function optional<TValue>(value: TValue | null): TValue | undefined {
  return value ?? undefined;
}

type WrittenPanel = WrittenChallengeCase["panels"][number];
type WrittenNode = WrittenChallengeCase["nodes"][number];

function toPanel(panel: WrittenPanel): ChapterCasePanel {
  return {
    metrics: panel.metrics.map((metric) => ({
      label: metric.label,
      note: optional(metric.note),
      value: metric.value,
    })),
    note: optional(panel.note),
    title: optional(panel.title),
  };
}

function toChoice(choice: WrittenNode["choices"][number]) {
  return {
    effects: choice.effects,
    id: choice.id,
    next: choice.next,
    notes: choice.notes.map((note) => ({
      example: optional(note.example),
      kind: note.kind,
      skill: note.skill,
      text: note.text,
    })),
    quality: choice.quality,
    replies: choice.replies,
    text: choice.text,
    timeJump: choice.timeJump
      ? {
          label: choice.timeJump.label,
          panel: choice.timeJump.panel ? toPanel(choice.timeJump.panel) : undefined,
        }
      : undefined,
  };
}

type GraphChoice = Pick<ChapterCaseMove, "notes" | "quality" | "replies" | "timeJump"> & {
  effects: { change: number; meter: string }[];
  id: string;
  next: string;
  text: string;
};

type GraphNode = Pick<ChapterCaseBeat, "id" | "messages" | "prompt" | "visual"> & {
  choices: GraphChoice[];
};

/** Nodes lead to nodes or endings through each choice's `next`, as stored steps held them. */
export type ChallengeGraph = Pick<
  ChapterCase,
  "deadline" | "mission" | "panels" | "setting" | "skills" | "team" | "title" | "variant"
> & {
  endings: { id: string; outcome: string }[];
  meters: (Omit<ChapterCaseMeter, "id"> & { id: string })[];
  nodes: GraphNode[];
  startNodeId: string;
};

/** The writer's decision graph, its choices shuffled once per case so the strong one moves. */
export function toChallengeGraph({
  variant,
  written,
}: {
  variant: ChapterCase["variant"];
  written: WrittenChallengeCase;
}): ChallengeGraph {
  return {
    deadline: optional(written.deadline),
    endings: written.endings,
    meters: written.meters,
    mission: written.mission,
    nodes: written.nodes.map((node) => ({
      choices: seededShuffle(
        node.choices.map((choice) => toChoice(choice)),
        `${written.title}:${node.id}`,
      ),
      id: node.id,
      messages: node.messages,
      prompt: node.prompt,
      visual: optional(node.visual),
    })),
    panels: written.panels.map((panel) => toPanel(panel)),
    setting: written.setting,
    skills: written.skills,
    startNodeId: written.startNodeId,
    team: written.team,
    title: written.title,
    variant,
  };
}

/** Meters keep the old walk's 0–100 clamp: an `add` never takes one past either end. */
function meterOperation(change: number, meter: string): SituationOperation {
  const amount =
    change >= 0 ? `min(${change}, ${CASE_METER_MAX} - ${meter})` : `max(${change}, -${meter})`;

  return { amount, op: "add", quantity: meter };
}

function jumpOperation(next: string, beatIds: ReadonlySet<string>): SituationOperation {
  return beatIds.has(next) ? { beat: next, op: "goto" } : { op: "end", outcome: next };
}

/**
 * Nodes in the order a run can reach them, so every `goto` points to a later beat: by the longest
 * route from the start, ties in the graph's own order.
 */
function orderNodes(graph: ChallengeGraph): GraphNode[] {
  const index = new Map(graph.nodes.map((node, position) => [node.id, position]));
  const depth = new Map<string, number>([[graph.startNodeId, 0]]);

  const deepen = (node: GraphNode) => {
    const at = depth.get(node.id);

    if (at === undefined) {
      return;
    }

    for (const { next } of node.choices) {
      if (index.has(next) && (depth.get(next) ?? -1) < at + 1) {
        depth.set(next, at + 1);
      }
    }
  };

  graph.nodes.forEach(() => graph.nodes.forEach(deepen));

  const rank = (node: GraphNode) => depth.get(node.id) ?? Number.POSITIVE_INFINITY;

  return graph.nodes.toSorted(
    (left, right) =>
      rank(left) - rank(right) || (index.get(left.id) ?? 0) - (index.get(right.id) ?? 0),
  );
}

function toMove({
  beatIds,
  choice,
  meterIds,
}: {
  beatIds: ReadonlySet<string>;
  choice: GraphChoice;
  meterIds: ReadonlyMap<string, string>;
}) {
  const adds = choice.effects.flatMap((effect) => {
    const meter = meterIds.get(effect.meter);
    return meter ? [meterOperation(effect.change, meter)] : [];
  });

  return {
    id: choice.id,
    label: choice.text,
    notes: choice.notes,
    ops: [...adds, jumpOperation(choice.next, beatIds)],
    quality: choice.quality,
    replies: choice.replies,
    ...(choice.timeJump && { timeJump: choice.timeJump }),
  };
}

/**
 * The writer's graph as a chapter case: nodes become beats, meter effects become clamped `add`s on
 * 0–100 meters, `next` becomes `goto` or `end`, endings become outcomes. Every path keeps its
 * moves' quality, meters and notes. The stored-step migration does the same in SQL.
 */
export function toChapterCase(graph: ChallengeGraph): ChapterCase {
  const meterIds = new Map(graph.meters.map((meter, index) => [meter.id, `meter${index + 1}`]));
  const beatIds = new Set(graph.nodes.map((node) => node.id));

  return {
    beats: orderNodes(graph).map((node) => ({
      id: node.id,
      messages: node.messages,
      moves: node.choices.map((choice) => toMove({ beatIds, choice, meterIds })),
      prompt: node.prompt,
      ...(node.visual && { visual: node.visual }),
    })),
    ...(graph.deadline !== undefined && { deadline: graph.deadline }),
    meters: graph.meters.map((meter) => ({
      goodWhen: meter.goodWhen,
      id: meterIds.get(meter.id) ?? meter.id,
      label: meter.label,
      start: meter.start,
    })),
    mission: graph.mission,
    outcomes: graph.endings.map((ending) => ({ id: ending.id, text: ending.outcome })),
    panels: graph.panels,
    setting: graph.setting,
    skills: graph.skills,
    team: graph.team,
    title: graph.title,
    variant: graph.variant,
  };
}

/** A stored path's choice ids as the case's choices, each at the beat it was picked; null if off the case. */
export function toChoicesOfCase(
  value: ChapterCase,
  choiceIds: readonly string[],
): SituationChoice[] | null {
  const choices: SituationChoice[] = [];

  for (const move of choiceIds) {
    const progress = getCaseProgress(value, choices);

    if (progress.status !== "deciding" || !progress.beat.moves.some((item) => item.id === move)) {
      return null;
    }

    choices.push({ beat: progress.beat.id, inputs: {}, move });
  }

  return choices;
}

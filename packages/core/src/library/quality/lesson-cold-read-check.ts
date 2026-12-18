import "server-only";
import { type ServiceTier } from "@zoonk/ai/provider-options";
import {
  type ColdReadScreen,
  matchesColdReadKey,
  readCold,
} from "@zoonk/ai/tasks/quality/lesson-cold-read";
import { isJsonObject } from "@zoonk/utils/json";
import {
  type SimulationContent,
  simulationContentSchema,
} from "../steps/contract/simulation-content";
import { type ConvertedScreen } from "../steps/written-screens";
import { type LessonGateProblem } from "./lesson-quality-gate";

type ShownScreen = Extract<ConvertedScreen, { ok: true }>;

/** What the learner never sees before they answer: keys, reasons, feedback and the app's links. */
const HIDDEN_KEYS = new Set([
  "acceptedAnswers",
  "answer",
  "basis",
  "consequence",
  "correctReason",
  "expected",
  "explains",
  "explanation",
  "isCorrect",
  "keyPoints",
  "reason",
  "reveal",
  "sampleAnswer",
  "situation",
  "standsAlone",
]);

function withoutKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => withoutKeys(item));
  }

  if (!isJsonObject(value)) {
    return value;
  }

  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !HIDDEN_KEYS.has(key))
      .map(([key, item]) => [key, withoutKeys(item)]),
  );
}

function readSimulation(screen: ShownScreen): SimulationContent | null {
  if (screen.kind !== "simulation") {
    return null;
  }

  const parsed = simulationContentSchema.safeParse(screen.content);
  return parsed.success ? parsed.data : null;
}

/** A guess and a situation's moves are never scored, so the reader isn't asked to be right. */
function isScored(screen: ShownScreen): boolean {
  const simulation = readSimulation(screen);

  if (simulation) {
    return simulation.screen.kind === "twist";
  }

  const { content } = screen;
  return !isJsonObject(content) || (content.variant !== "guess" && content.situation === undefined);
}

/**
 * A situation's first move, before anything explains it: a way back, a twist or a guess comes
 * after teaching that may rightly settle it.
 */
function isFirstMove(screen: ShownScreen): boolean {
  const simulation = readSimulation(screen);

  if (simulation) {
    return simulation.screen.kind === "run";
  }

  const { content } = screen;

  return (
    isJsonObject(content) &&
    isJsonObject(content.situation) &&
    content.situation.replays === undefined
  );
}

/** What a situation's screen shows before a move: its case and moves, never its paths or outcomes. */
function toSimulationView({ screen, situation }: SimulationContent): object {
  const twist =
    screen.kind === "twist" ? situation.twists.find((entry) => entry.id === screen.twist) : null;

  return {
    beats: situation.beats.map(({ lines, moves, prompt }) => ({
      lines,
      moves: moves.map(({ inputs, label }) => ({
        inputs: inputs.map((input) => ({ ...input, id: undefined })),
        label,
      })),
      prompt,
    })),
    facts: situation.facts.map(({ label, unit, value }) => ({ label, unit, value })),
    quantities: situation.quantities.map(({ label, start, unit }) => ({ label, start, unit })),
    turns: situation.turns.map(({ name }) => name),
    ...(twist
      ? {
          twist: {
            facts: twist.facts,
            options: twist.kind === "predict" ? twist.options.map(({ text }) => text) : undefined,
            prompt: twist.prompt,
          },
        }
      : {}),
  };
}

function toColdScreen(screen: ShownScreen): ColdReadScreen {
  const simulation = readSimulation(screen);
  const content = simulation ? toSimulationView(simulation) : withoutKeys(screen.content);
  const scored = isActing(screen) ? { scored: isScored(screen) } : {};

  return {
    content: isJsonObject(content) ? { ...content, ...scored } : content,
    kind: screen.kind,
  };
}

function isActing(screen: ShownScreen): boolean {
  if (screen.kind === "hook") {
    return isJsonObject(screen.content) && screen.content.variant === "guess";
  }

  if (screen.kind === "simulation") {
    return readSimulation(screen)?.screen.kind !== "rule";
  }

  return screen.kind === "check" || screen.kind === "activity" || screen.kind === "typedAnswer";
}

function readOptions(content: object): { isCorrect?: unknown; text?: unknown }[] {
  if (!isJsonObject(content)) {
    return [];
  }

  const check = isJsonObject(content.check) ? content.check : content;
  return Array.isArray(check.options) ? check.options.filter((option) => isJsonObject(option)) : [];
}

/** The option a graded screen accepts; a decision or a guess has no key to solve against. */
function findKey(screen: ShownScreen): string | null {
  if (!isScored(screen) || (screen.kind !== "check" && screen.kind !== "activity")) {
    return null;
  }

  const key = readOptions(screen.content).find((option) => option.isCorrect === true)?.text;
  return typeof key === "string" ? key : null;
}

function explainsOf(screen: ConvertedScreen | undefined): number | null {
  return screen?.ok && isJsonObject(screen.content) && typeof screen.content.explains === "number"
    ? screen.content.explains
    : null;
}

type Read = { index: number; order: "explainFirst" | "tryFirst" };

type ReadPositions = Read & { readSoFar: number[] };

/**
 * Each acting screen read cold after the screens before it; a decision is also read the way a
 * learner who reads first meets it, after the explanations that name it.
 */
function listReads(screens: readonly ConvertedScreen[]): ReadPositions[] {
  return screens.flatMap((screen, index): ReadPositions[] => {
    if (!screen.ok || !isActing(screen)) {
      return [];
    }

    const before = Array.from({ length: index }, (_, position) => position).filter(
      (position) => screens[position]?.ok,
    );

    const explanations = screens.flatMap((other, position) =>
      position > index && explainsOf(other) === index ? [position] : [],
    );

    return [
      { index, order: "tryFirst", readSoFar: before },
      ...(explanations.length > 0
        ? [{ index, order: "explainFirst" as const, readSoFar: [...before, ...explanations] }]
        : []),
    ];
  });
}

export function listColdReads({
  analytics,
  language,
  screens,
  serviceTier,
}: {
  analytics?: Parameters<typeof readCold>[0]["analytics"];
  language: string;
  screens: readonly ConvertedScreen[];
  serviceTier?: ServiceTier;
}) {
  const shown = (position: number) => {
    const screen = screens[position];
    return screen?.ok ? [toColdScreen(screen)] : [];
  };

  return listReads(screens).flatMap((read) => {
    const screen = screens[read.index];

    return screen?.ok
      ? [
          {
            index: read.index,
            input: {
              analytics,
              language,
              readSoFar: read.readSoFar.flatMap((position) => shown(position)),
              screen: toColdScreen(screen),
              serviceTier,
            },
            key: findKey(screen),
            opensSituation: isFirstMove(screen),
            order: read.order,
            positions: read.readSoFar.filter((position) => screens[position]?.ok),
          },
        ]
      : [];
  });
}

export type ColdReadStats = {
  reads: number;
  coldFailed: number;
  solves: number;
  mismatched: number;
};

export async function readLessonScreen({
  input,
  ...read
}: ReturnType<typeof listColdReads>[number]) {
  const { data } = await readCold(input);
  return { data, readSoFar: input.readSoFar, ...read };
}

/** The screen a reader quoted from, so the fix goes where the sentence is; the move's own if none. */
function findQuotedScreen({
  index,
  positions,
  readSoFar,
  sentence,
}: Pick<Awaited<ReturnType<typeof readLessonScreen>>, "index" | "positions" | "readSoFar"> & {
  sentence: string;
}): number {
  const quoted = sentence.trim();
  const found = readSoFar.findIndex((screen) => JSON.stringify(screen).includes(quoted));

  return positions[found] ?? index;
}

/**
 * The cold read and the blind solve: a reader with only the screens before each acting screen must
 * know what the object is and what to do, must reach a graded screen's key without seeing it, and
 * must not find the move already settled by a context sentence. `problems` go to the fix round;
 * `giveaways` are recorded only, since a reader flags a fact the question needs about as often as a
 * real leak.
 */
export function checkColdReads(results: readonly Awaited<ReturnType<typeof readLessonScreen>>[]) {
  const problems: LessonGateProblem[] = [];
  const giveaways: LessonGateProblem[] = [];
  const stats: ColdReadStats = { coldFailed: 0, mismatched: 0, reads: 0, solves: 0 };

  for (const result of results) {
    const { data, key, ...read } = result;
    const where = read.order === "explainFirst" ? " (read after its explanations)" : "";
    stats.reads += 1;

    if (!data.enoughToAct) {
      stats.coldFailed += 1;

      problems.push({
        problem: `Cold read${where}: a newcomer who read only the screens before this one can't act on it. Missing: ${data.missing ?? "what it is or what to do"}. Introduce it on a context screen before it, or say it on this screen.`,
        screen: read.index,
        source: "review",
      });
    }

    if (data.decidedBy && read.opensSituation && read.order === "tryFirst") {
      problems.push({
        problem: `Cold read: "${data.decidedBy}" settles the decision before the learner makes it. A context screen says what the object is and what the job needs, never the rule that picks a move: say that rule on an explanation after the decision.`,
        screen: findQuotedScreen({ ...result, sentence: data.decidedBy }),
        source: "review",
      });
    }

    if (data.giveaway) {
      giveaways.push({
        problem: `Blind solve: "${data.giveaway}" points at the answer before the learner thinks. Word it so every option reads alike.`,
        screen: read.index,
        source: "review",
      });
    }

    if (key !== null && data.answer !== null && read.order === "tryFirst") {
      stats.solves += 1;

      if (!matchesColdReadKey(data.answer, key)) {
        stats.mismatched += 1;

        problems.push({
          problem: `Blind solve: solved from the screens before it without the key, a reader picked "${data.answer}", not the marked "${key}". Check the key; if it's right, make sure an earlier screen teaches what decides it.`,
          screen: read.index,
          source: "review",
        });
      }
    }
  }

  return { giveaways, problems, stats };
}

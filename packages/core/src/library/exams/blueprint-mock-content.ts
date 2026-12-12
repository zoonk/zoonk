import { type BlueprintExtraction } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { type ExamStructure, type SectionNavigation } from "./blueprint-contract";
import { type KeptFacts, keptOr } from "./blueprint-kept";
import { toPointsScoring } from "./blueprint-points-content";
import { toWrittenGrading } from "./blueprint-written-facts";
import { normalizePenalty } from "./marking-penalty";
import { findTaskSubjects } from "./written-task-subjects";

type Extraction = BlueprintExtraction;
type MockConditions = NonNullable<ExamStructure["mock"]>;

function toSectionDetails({
  id,
  kept,
  section,
}: {
  id: string;
  kept: KeptFacts;
  section: NonNullable<Extraction["mock"]>["sections"][number];
}): { breakAfterMinutes?: number; navigation?: SectionNavigation; tools?: string } {
  const breakAfterMinutes = keptOr({
    gap: null,
    id: `${id}.breakAfterMinutes`,
    kept,
    value: section.breakAfterMinutes,
  });

  const tools = keptOr({ gap: null, id: `${id}.tools`, kept, value: section.tools });

  const navigation = keptOr({
    gap: null,
    id: `${id}.navigation`,
    kept,
    value: toNavigation(section),
  });

  return {
    ...(breakAfterMinutes ? { breakAfterMinutes } : {}),
    ...(navigation ? { navigation } : {}),
    ...(tools ? { tools } : {}),
  };
}

function toNavigation(
  section: NonNullable<Extraction["mock"]>["sections"][number],
): SectionNavigation | null {
  const { navigation } = section;

  if (!navigation) {
    return null;
  }

  const rules = {
    answerChanges:
      navigation.forwardOnly && navigation.answerChanges && navigation.answerChanges > 0
        ? navigation.answerChanges
        : null,
    forwardOnly: navigation.forwardOnly,
    itemSeconds:
      navigation.itemSeconds && navigation.itemSeconds > 0 ? navigation.itemSeconds : null,
    mustAnswer: navigation.mustAnswer,
  };

  return rules.forwardOnly || rules.mustAnswer || rules.itemSeconds ? rules : null;
}

function toPlays({
  id,
  kept,
  task,
}: {
  id: string;
  kept: KeptFacts;
  task: { plays: number | null };
}): 1 | 2 | null {
  const plays = keptOr({ gap: null, id: `${id}.plays`, kept, value: task.plays });
  return plays === 1 || plays === 2 ? plays : null;
}

function toTaskSubjects({
  id,
  kept,
  names,
  subjects,
}: {
  id: string;
  kept: KeptFacts;
  names: readonly string[] | undefined;
  subjects: ExamStructure["subjects"];
}): { subjects?: string[] } {
  const found =
    names && kept.has(`${id}.subjects`)
      ? findTaskSubjects({ names, subjects }).map((subject) => subject.name)
      : [];

  return found.length > 0 ? { subjects: found } : {};
}

type MockSection = MockConditions["sections"][number];

function splitEvenly(value: number | null, parts: number): number | null | undefined {
  return value === null ? null : value % parts === 0 ? value / parts : undefined;
}

/**
 * A section given in equal, separately timed modules is stored as its modules ("Math, module 1"),
 * since each has its own clock and an adaptive exam routes the later ones.
 */
function toModules({
  modules,
  section,
}: {
  modules: number | null;
  section: MockSection;
}): MockSection[] {
  const questions = modules ? splitEvenly(section.questions, modules) : undefined;
  const minutes = modules ? splitEvenly(section.minutes, modules) : undefined;

  if (
    !modules ||
    modules < 2 ||
    section.kind !== "objective" ||
    questions === undefined ||
    minutes === undefined
  ) {
    return [section];
  }

  const { breakAfterMinutes, ...rest } = section;

  return Array.from({ length: modules }, (_, index) => ({
    ...rest,
    minutes,
    name: `${section.name}, module ${index + 1}`,
    questions,
    ...(index === modules - 1 && breakAfterMinutes ? { breakAfterMinutes } : {}),
  }));
}

function toSections({
  kept,
  mock,
  subjects,
}: {
  kept: KeptFacts;
  mock: NonNullable<Extraction["mock"]>;
  subjects: ExamStructure["subjects"];
}) {
  const ids = mock.sections.map((_, index) => `mock.sections.${index}`);

  const confirmedSections = mock.sections.map(
    (section, index) =>
      kept.has(ids[index] ?? "") ||
      (section.kind === "written" &&
        section.tasks.some((_, taskIndex) => kept.has(`${ids[index]}.tasks.${taskIndex}`))),
  );

  if (!confirmedSections.every(Boolean)) {
    return [];
  }

  const daysKept = mock.sections.every(
    (section, index) => section.day === null || kept.has(`${ids[index]}.day`),
  );

  return mock.sections.flatMap((section, index) =>
    toModules({
      modules: kept.has(`${ids[index]}.modules`) ? section.modules : null,
      section: {
        day: daysKept ? section.day : null,
        kind: section.kind,
        minutes: keptOr({ gap: null, id: `${ids[index]}.minutes`, kept, value: section.minutes }),
        name: section.name,
        ...(section.session?.trim() && kept.has(`${ids[index]}.session`)
          ? { session: section.session.trim() }
          : {}),
        questions:
          section.kind === "written"
            ? null
            : keptOr({ gap: null, id: `${ids[index]}.questions`, kept, value: section.questions }),
        tasks: (section.tasks ?? []).flatMap((task, taskIndex) => {
          const id = `${ids[index]}.tasks.${taskIndex}`;

          if (task.count <= 0 || !kept.has(id)) {
            return [];
          }

          const plays = toPlays({ id, kept, task });

          const description =
            section.kind === "listening"
              ? keptOr({ gap: "", id: `${id}.description`, kept, value: task.description })
              : task.description;

          const { handwritten, lines, officialIdentifier, points } = task;
          const grading = toWrittenGrading({ grading: task.grading, id, kept });
          const verifiedPoints = points && points > 0 && kept.has(`${id}.points`) ? points : null;

          return [
            {
              count: task.count,
              description,
              ...(plays ? { plays } : {}),
              ...(grading ? { grading } : {}),
              ...(typeof handwritten === "boolean" && kept.has(`${id}.handwritten`)
                ? { handwritten }
                : {}),
              ...(lines && lines > 0 && kept.has(`${id}.lines`) ? { lines } : {}),
              ...(verifiedPoints ? { points: verifiedPoints } : {}),
              ...(officialIdentifier?.trim() && kept.has(`${id}.officialIdentifier`)
                ? { officialIdentifier: officialIdentifier.trim() }
                : {}),
              ...toTaskSubjects({ id, kept, names: task.subjects, subjects }),
            },
          ];
        }),
        ...toSectionDetails({ id: ids[index] ?? "", kept, section }),
      },
    }),
  );
}

/**
 * The method is one claim among the scoring's: the minimums, points and scale the check confirmed
 * stay without it, and a confirmed penalty states the method itself.
 */
function toKeptMethod({ kept, mock }: { kept: KeptFacts; mock: NonNullable<Extraction["mock"]> }) {
  if (kept.has("mock.scoring")) {
    return mock.scoring.method;
  }

  return kept.has("mock.scoring.wrongPenalty") ? ("wrongCancelsRight" as const) : null;
}

function toScoring({
  kept,
  mock,
  partNames,
  subjects,
}: {
  kept: KeptFacts;
  mock: NonNullable<Extraction["mock"]>;
  partNames: readonly string[];
  subjects: ExamStructure["subjects"];
}) {
  const { description, relative, scale, wrongPenalty } = mock.scoring;

  const method = toKeptMethod({ kept, mock });

  const penalty =
    method === "wrongCancelsRight" && typeof wrongPenalty === "number"
      ? keptOr({ gap: null, id: "mock.scoring.wrongPenalty", kept, value: wrongPenalty })
      : null;

  return {
    description:
      method === "other"
        ? description
        : keptOr({ gap: "", id: "mock.scoring.description", kept, value: description }),
    method: method ?? ("other" as const),
    ...(relative && kept.has("mock.scoring.relative") ? { relative: true } : {}),
    ...(penalty === null ? {} : { wrongPenalty: normalizePenalty(penalty) }),
    ...toScale({ kept, scale }),
    ...toPointsScoring({ kept, mock, partNames, subjects }),
  };
}

type ReadScale = NonNullable<NonNullable<Extraction["mock"]>["scoring"]["scale"]>;

function toScoreTable({ kept, scale }: { kept: KeptFacts; scale: ReadScale }) {
  const { table } = scale;
  const citations = kept.get("mock.scoring.scale.table");

  const verified =
    table &&
    citations &&
    kept.has("edition.year") &&
    table.scores.length >= 2 &&
    table.scores.every(
      (score, index, scores) =>
        score >= scale.min && score <= scale.max && score >= (scores[index - 1] ?? scale.min),
    );

  return verified ? { citations, scores: table.scores, year: table.year } : null;
}

function toScale({
  kept,
  scale,
}: {
  kept: KeptFacts;
  scale: ReadScale | null;
}): { scale: NonNullable<MockConditions["scoring"]["scale"]> } | null {
  if (!scale || scale.max <= scale.min) {
    return null;
  }

  const chart = toScoreTable({ kept, scale });

  // The checked rows can establish both endpoints even if the notice never names the scale.
  if (!kept.has("mock.scoring.scale")) {
    if (!chart || chart.scores[0] !== scale.min || chart.scores.at(-1) !== scale.max) {
      return null;
    }

    return {
      scale: {
        fromPercent: null,
        max: scale.max,
        min: scale.min,
        name: null,
        passScore: null,
        step: null,
        table: chart,
      },
    };
  }

  const { fromPercent } = scale;
  const PERCENT = 100;

  const landsOnScale =
    fromPercent !== null &&
    fromPercent.perPercent > 0 &&
    fromPercent.base >= scale.min &&
    fromPercent.base + fromPercent.perPercent * PERCENT <= scale.max;

  return {
    scale: {
      fromPercent: landsOnScale && !chart ? fromPercent : null,
      ...(chart && { table: chart }),
      max: scale.max,
      min: scale.min,
      name: scale.name,
      passScore:
        scale.passScore !== null && scale.passScore >= scale.min && scale.passScore <= scale.max
          ? scale.passScore
          : null,
      step: scale.step && scale.step > 0 ? scale.step : null,
    },
  };
}

export function toMock({
  extraction,
  kept,
  partNames,
  subjects,
}: {
  extraction: Extraction;
  kept: KeptFacts;
  partNames: readonly string[];
  subjects: ExamStructure["subjects"];
}) {
  const { mock } = extraction;
  const citations = [...kept.entries()].find(([id]) => id.startsWith("mock."))?.[1];

  if (!mock || !citations) {
    return null;
  }

  const conditions = {
    adaptive: mock.adaptive && kept.has("mock.adaptive"),
    citations,
    order: keptOr({ gap: null, id: "mock.order", kept, value: mock.order }),
    scoring: toScoring({ kept, mock, partNames, subjects }),
    sections: toSections({ kept, mock, subjects }),
    timeLimitMinutes: keptOr({
      gap: null,
      id: "mock.timeLimitMinutes",
      kept,
      value: mock.timeLimitMinutes,
    }),
    totalQuestions: keptOr({
      gap: null,
      id: "mock.totalQuestions",
      kept,
      value: mock.totalQuestions,
    }),
  } satisfies MockConditions;

  const hasScoringDetails = Object.keys(conditions.scoring).some(
    (key) => key !== "description" && key !== "method",
  );

  const known =
    kept.has("mock.scoring") ||
    hasScoringDetails ||
    conditions.sections.length > 0 ||
    conditions.timeLimitMinutes !== null ||
    conditions.totalQuestions !== null;

  return known ? conditions : null;
}

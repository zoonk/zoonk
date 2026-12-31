import { type BlueprintExtraction } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { type ExamStructure, type SectionNavigation } from "./blueprint-contract";
import { type KeptFacts, keptOr } from "./blueprint-kept";

type MockSection = NonNullable<ExamStructure["mock"]>["sections"][number];
type ReadSection = NonNullable<BlueprintExtraction["mock"]>["sections"][number];

/** Undefined when the value doesn't split into equal whole parts. */
function splitEvenly(value: number | null, parts: number): number | null | undefined {
  if (value === null) {
    return null;
  }

  return value % parts === 0 ? value / parts : undefined;
}

/**
 * A section given in equal, separately timed modules is stored as its modules ("Math, module 1"),
 * since each has its own clock and an adaptive exam routes the later ones.
 */
export function toModules({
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

export function toSectionDetails({
  id,
  kept,
  section,
}: {
  id: string;
  kept: KeptFacts;
  section: ReadSection;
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

function toNavigation(section: ReadSection): SectionNavigation | null {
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

const LENGTH_LIMITS = ["lines", "maxWords", "minLines", "minWords"] as const;
type LengthLimits = Partial<Record<(typeof LENGTH_LIMITS)[number], number | null>>;

export function toLengthLimits({
  id,
  kept,
  task,
}: {
  id: string;
  kept: KeptFacts;
  task: LengthLimits;
}) {
  return Object.fromEntries(
    LENGTH_LIMITS.flatMap((limit) => {
      const value = task[limit];
      return value && value > 0 && kept.has(`${id}.${limit}`) ? [[limit, value]] : [];
    }),
  );
}

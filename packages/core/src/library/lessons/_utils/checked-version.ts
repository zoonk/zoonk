import "server-only";
import { type ServiceTier } from "@zoonk/ai/provider-options";
import { isPlannedActivity } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { fixLessonDraft } from "@zoonk/ai/tasks/lesson-writer/lesson-fix";
import { type writeLessonDraft } from "@zoonk/ai/tasks/lesson-writer/lesson-writer";
import { type WrittenLesson } from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { type CitedDocuments, citeMaterial } from "@zoonk/ai/tasks/material/cite-material";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { recordPracticeLosses, writtenPracticeLosses } from "../../quality/lesson-quality-decision";
import { type LessonWritingContext, runLessonQualityGate } from "../../quality/lesson-quality-gate";
import { repairWrittenLesson } from "../../quality/lesson-repairs";
import { withOwnNumbers } from "../../quality/own-numbers";
import { type SourceVersion, toSourceVersions } from "../../sources/content-review-flags";
import { formatMaterialPages } from "../../sources/material-pages";
import { addQuestionBases } from "../../steps/question-bases";
import { type ConvertedScreen } from "../../steps/written-screens";
import { type LessonWritingInputs } from "./lesson-writing-inputs";
import { type LessonScreenToSave, type ScreenProvenance } from "./save-lesson-content";
import { type ScreenCitation, describeWrittenScreen, toScreenCitations } from "./screen-citations";

export type LessonAnalytics = Parameters<typeof writeLessonDraft>[0]["analytics"];

export type WrittenVersion = {
  fixRunId?: string;
  lesson: WrittenLesson;
  provenanceByScreen: ScreenProvenance[];
};

export type GateResult = Awaited<ReturnType<typeof runLessonQualityGate>>;

/** `sources` are the versions of the documents `context` gives the writer. */
export type LessonGate = {
  analytics?: LessonAnalytics;
  context: LessonWritingContext;
  fallbackScreens?: number[];
  serviceTier?: ServiceTier;
  sources: SourceVersion[];
  writerModel: string;
};

export type CheckedVersion = {
  screens: ConvertedScreen[];
  status: "passed";
  version: WrittenVersion;
};

function getLessonDocumentKind(inputs: LessonWritingInputs): CitedDocuments {
  return inputs.material.length > 0 ? "material" : "sources";
}

export function getLessonDocuments(inputs: LessonWritingInputs) {
  return getLessonDocumentKind(inputs) === "material" ? inputs.material : inputs.sources;
}

export function readLessonSources(inputs: LessonWritingInputs): SourceVersion[] {
  return toSourceVersions(getLessonDocuments(inputs));
}

function withTableSources({
  provenance,
  tables,
}: {
  provenance: ScreenProvenance;
  tables: readonly SourceVersion[];
}): ScreenProvenance {
  const read = new Set(provenance.sources.map((source) => source.sourceId));
  const added = tables.filter((table) => !read.has(table.sourceId));

  return added.length > 0
    ? { ...provenance, sources: [...provenance.sources, ...added] }
    : provenance;
}

export function toScreensToSave({
  citations,
  inputs,
  screens,
  version,
}: {
  citations: readonly (ScreenCitation | null)[];
  inputs: LessonWritingInputs;
  screens: readonly ConvertedScreen[];
  version: WrittenVersion;
}): LessonScreenToSave[] {
  const stored = screens.flatMap((screen, index) =>
    screen.ok && version.provenanceByScreen[index] ? [index] : [],
  );

  const positions = screens.map((_, index) => {
    const position = stored.indexOf(index);
    return position === -1 ? null : position;
  });

  const withBases = addQuestionBases({ lesson: version.lesson, positions, screens });

  return stored.flatMap((index) => {
    const screen = withBases[index];
    const provenance = version.provenanceByScreen[index];

    const skillId =
      inputs.spec.screens[index]?.skills
        .map((skillIndex) => inputs.skillIds[skillIndex])
        .find((id) => Boolean(id)) ?? null;

    if (!screen?.ok || !provenance) {
      return [];
    }

    return [
      {
        citation: citations[index] ?? null,
        content: withOwnNumbers({ content: screen.content, pages: inputs.material }),
        kind: screen.kind,
        mathItem: screen.mathItem,
        provenance: withTableSources({ provenance, tables: screen.sources ?? [] }),
        skillId,
        standsAlone: screen.standsAlone,
      },
    ];
  });
}

type CiteScreensInput = {
  analytics?: LessonAnalytics;
  inputs: LessonWritingInputs;
  lesson: WrittenLesson;
  serviceTier?: ServiceTier;
};

/** Model failures throw so the citation step can retry; use `citeScreensIfPossible` when citations are optional. */
export async function citeScreens({
  analytics,
  inputs,
  lesson,
  serviceTier,
}: CiteScreensInput): Promise<(ScreenCitation | null)[]> {
  const pages = getLessonDocuments(inputs);

  if (pages.length === 0) {
    return [];
  }

  const { data } = await citeMaterial({
    analytics,
    documents: getLessonDocumentKind(inputs),
    material: formatMaterialPages(pages),
    screens: lesson.screens.map((screen) => describeWrittenScreen(screen)),
    serviceTier,
  });

  return toScreenCitations({
    citations: data.citations,
    pages,
    screenCount: lesson.screens.length,
  });
}

/** Citation failures are omitted; use `citeScreens` when the caller must retry them. */
export async function citeScreensIfPossible(
  input: CiteScreensInput,
): Promise<(ScreenCitation | null)[]> {
  const { data, error } = await safeAsync(() => citeScreens(input));

  if (error) {
    logWarning("Citing a lesson's screens failed; they're kept without citations", error.name);
  }

  return data ?? [];
}

export async function checkFixedLesson({
  fixed,
  gate,
  review,
}: {
  fixed: WrittenLesson;
  gate: LessonGate;
  review: boolean | "practice";
}): Promise<GateResult> {
  return runLessonQualityGate({
    ...gate,
    fallbackScreens: gate.fallbackScreens ?? [],
    lesson: fixed,
    review,
  });
}

export function practiceFallback({
  attempted,
  blocking,
  gate,
}: {
  attempted: readonly (number | null)[];
  blocking: GateResult["blocking"];
  gate: LessonGate;
}): LessonGate | null {
  if (gate.fallbackScreens) {
    return null;
  }

  const failed = new Set(blocking.map((problem) => problem.screen));

  const fallbackScreens = gate.context.spec.screens.flatMap((screen, index) =>
    isPlannedActivity(screen) && attempted.includes(index) && failed.has(index) ? [index] : [],
  );

  return fallbackScreens.length > 0 ? { ...gate, fallbackScreens } : null;
}

export async function fixVersionDraft({
  draft,
  first,
  gate,
  lessonId,
}: {
  lessonId: string;
  draft: WrittenVersion;
  first: GateResult;
  gate: LessonGate;
}): Promise<WrittenVersion> {
  const droppedVisuals = first.minor.filter(({ code, screen }) => {
    const written = screen === null ? undefined : draft.lesson.screens[screen];
    return code === "plannedVisual" && written?.kind === "explanation" && written.explore;
  });

  const fix = await fixLessonDraft({
    ...gate.context,
    analytics: gate.analytics,
    checkInstead: gate.fallbackScreens,
    lesson: draft.lesson,
    model: gate.writerModel,
    problems: [...first.blocking, ...droppedVisuals].map((problem) => ({
      ...problem,
      // The reader of one screen can be wrong, as a reviewer can: the fixer judges it first.
      source: problem.source === "code" && problem.code !== "practiceScreen" ? "check" : "review",
    })),
    serviceTier: gate.serviceTier,
  });

  const changed = new Set(fix.data.changedScreens);

  const repaired = repairWrittenLesson({
    country: gate.context.country,
    language: gate.context.language,
    lesson: fix.data.lesson,
    spec: gate.context.spec,
  });

  const fixed = { ...fix.provenance, sources: gate.sources };

  const losses = writtenPracticeLosses({
    blocking: first.blocking,
    fallbackScreens: gate.fallbackScreens,
    lesson: repaired,
    spec: gate.context.spec,
    stage: "repair",
  });

  await recordPracticeLosses({ lessonId, losses, runId: fix.provenance.runId });

  return {
    fixRunId: fix.provenance.runId,
    lesson: repaired,
    provenanceByScreen: fix.data.lesson.screens.map(
      (_, index) => (changed.has(index) ? fixed : draft.provenanceByScreen[index]) ?? fixed,
    ),
  };
}

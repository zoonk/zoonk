import "server-only";
import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { type PublishedLessonScreen } from "@zoonk/ai/tasks/lesson-spec/lesson-activity-plan";
import { writeLessonActivities } from "@zoonk/ai/tasks/lesson-writer/lesson-activities";
import { type DataTables } from "../../quality/_utils/table-cells";
import { drawScreen } from "../../quality/drawn-screens";
import { checkLessonPrograms } from "../../quality/lesson-program-checks";
import { type ConvertedScreen, toStepContent } from "../../steps/written-screens";
import { type toWritingContext } from "./lesson-writing-inputs";

type Analytics = Parameters<typeof writeLessonActivities>[0]["analytics"];

export const ACTIVITY_SERVICE_TIER = chooseServiceTier({ wait: "soon" });

type Written = { converted: ConvertedScreen; dataProblems: string[]; index: number };

type WrittenScreens = Awaited<ReturnType<typeof writeLessonActivities>>["data"];

function convertActivity({
  language,
  screen,
  tables,
}: {
  language: string;
  screen: WrittenScreens[number]["screen"] | undefined;
  tables: DataTables;
}): Omit<Written, "index"> {
  if (!screen) {
    return {
      converted: { ok: false, problems: ["The writer didn't write this screen."] },
      dataProblems: [],
    };
  }

  const drawn = drawScreen({ screen, tables });

  return {
    converted: toStepContent(drawn.screen, { allowImage: true, language }),
    dataProblems: drawn.problems,
  };
}

/** Each written activity through core's validator, then its programs run as a learner's would be. */
export async function checkWrittenActivities({
  indexes,
  language,
  tables,
  written,
}: {
  indexes: readonly number[];
  language: string;
  tables: DataTables;
  written: WrittenScreens;
}) {
  const screens: Written[] = indexes.map((index) => ({
    ...convertActivity({
      language,
      screen: written.find((entry) => entry.index === index)?.screen,
      tables,
    }),
    index,
  }));

  const programs = await checkLessonPrograms(screens.map(({ converted }) => converted));

  return screens.map(({ converted, dataProblems, index }, position) => ({
    converted: programs.screens[position] ?? converted,
    index,
    problems: [
      ...dataProblems,
      ...(converted.ok ? [] : converted.problems),
      ...programs.problems
        .filter((problem) => problem.screen === position)
        .map(({ problem }) => problem),
    ],
  }));
}

type CheckedActivity = Awaited<ReturnType<typeof checkWrittenActivities>>[number];

/** The activities with the model that wrote them, so a reviewer from another family reads them. */
export type WrittenActivity = CheckedActivity & { model: string };

/**
 * Writes the planned activities, or rewrites `earlier`'s with what failed them on the model that
 * wrote them, so one reviewer family reads every kept screen. One model call.
 */
export async function writeActivities({
  analytics,
  context,
  earlier,
  indexes,
  screens,
}: {
  analytics?: Analytics;
  context: ReturnType<typeof toWritingContext>;
  earlier?: readonly WrittenActivity[];
  indexes: readonly number[];
  screens: readonly PublishedLessonScreen[];
}) {
  const { data, provenance } = await writeLessonActivities({
    ...context,
    analytics,
    indexes,
    model: earlier?.[0]?.model,
    problems: (earlier ?? []).flatMap(({ index, problems }) =>
      problems.map((problem) => ({ problem, screen: index, source: "check" as const })),
    ),
    screens,
    serviceTier: ACTIVITY_SERVICE_TIER,
  });

  return { costUsd: provenance.costUsd, model: provenance.model, written: data };
}

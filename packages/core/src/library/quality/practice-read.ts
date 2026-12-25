import "server-only";
import { type WrittenLesson } from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { readPracticeScreens } from "@zoonk/ai/tasks/quality/read-practice-screens";
import { getContentFormattingLocale } from "@zoonk/utils/content-place";
import { isJsonObject, parseJsonOrNull } from "@zoonk/utils/json";
import { type ActivityStepContent, activityContentSchema } from "../activities/activity-templates";
import { type ScreenAlone, screensAlone } from "../activities/guide/turn-alone";
import { validateWrittenActivity } from "../activities/validate-activity";
import { type ConvertedScreen } from "../steps/written-screens";
import { type DataTables } from "./_utils/table-cells";
import { drawLessonScreens } from "./drawn-screens";
import { type LessonCheckProblem } from "./lesson-code-checks";
import { checkLessonPrograms } from "./lesson-program-checks";

type ReadOptions = Pick<Parameters<typeof readPracticeScreens>[0], "analytics" | "serviceTier">;
type Practice = { content: ActivityStepContent; screen: number };
type Verdict = Awaited<ReturnType<typeof readPracticeScreens>>["data"]["screens"][number];

function describe({ ask, isRight, right, said, text }: ScreenAlone, verdict: Verdict | undefined) {
  if (!verdict || (isRight(verdict.picked) && !verdict.missing)) {
    return null;
  }

  const [first = ""] = text.split("\n");
  const pressed = `pressed "${said(verdict.picked)}", where the key is "${right}"`;
  const why = verdict.missing ? `, and said: ${verdict.missing}` : ".";

  return `practice: Someone who saw only the screen "${first}" (${ask}) ${pressed}${why} Put what settles the answer on that screen, or correct the key if it's wrong.`;
}

/** One call to a cheap model, who answers every question of a lesson's practices seeing only its screen. */
export async function readPractices({
  language,
  practices,
  ...options
}: ReadOptions & { language: string; practices: readonly Practice[] }) {
  const read = practices.flatMap(({ content, screen }) =>
    screensAlone({ content, language }).map((alone) => ({ alone, screen })),
  );

  if (read.length === 0) {
    return { costUsd: 0, problems: [] };
  }

  const taught = practices.flatMap(({ content: { check } }) =>
    "explanation" in check ? [check.explanation] : [],
  );

  const { data, provenance } = await readPracticeScreens({
    ...options,
    screens: read.map(({ alone }) => alone.text),
    taught: taught.join("\n"),
  });

  return {
    costUsd: provenance.costUsd,
    problems: read.flatMap(({ alone, screen }, index): LessonCheckProblem[] => {
      const problem = describe(
        alone,
        data.screens.find((verdict) => verdict.screen === index + 1),
      );

      return problem ? [{ code: "practiceScreen", problem, screen }] : [];
    }),
  };
}

/** A written lesson's practices as they'd be stored, their programs run, the ones code can't play left out. */
async function findPractices(lesson: WrittenLesson, tables: DataTables): Promise<Practice[]> {
  const { lesson: drawn } = drawLessonScreens({ lesson, tables });

  const converted = drawn.screens.map((screen): ConvertedScreen => {
    const written = screen.kind === "activity" && parseJsonOrNull(screen.content);

    const validated = validateWrittenActivity(
      isJsonObject(written) && screen.kind === "activity"
        ? { ...written, template: screen.template }
        : null,
    );

    return validated.ok
      ? { content: validated.content, kind: "activity", mathItem: null, ok: true }
      : { ok: false, problems: [] };
  });

  const { problems, screens } = await checkLessonPrograms(converted);
  const failed = new Set(problems.map(({ screen }) => screen));

  return screens.flatMap((screen, index) => {
    const parsed =
      screen.ok && !failed.has(index) ? activityContentSchema.safeParse(screen.content) : null;

    return parsed?.success ? [{ content: parsed.data, screen: index }] : [];
  });
}

/** Reads a draft's practices before the draft is checked, so what's unclear goes to its one fix. */
export async function readLessonPractice({
  context,
  lesson,
  ...options
}: ReadOptions & {
  context: { country?: string | null; data?: DataTables; language: string };
  lesson: WrittenLesson;
}): Promise<LessonCheckProblem[]> {
  const practices = await findPractices(lesson, context.data ?? []);
  const language = getContentFormattingLocale({ ...context, country: context.country ?? null });
  const { problems } = await readPractices({ ...options, language, practices });
  return problems;
}

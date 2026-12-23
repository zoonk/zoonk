import "server-only";
import { getLocaleExampleSet } from "@/lib/public/examples/locale-example-sets";
import { type UnderstoodGoalView } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getExtracted } from "next-intl/server";

/** A file someone attaches, and the goal Zoonk read from it with it. */
export type DemoUnderstoodStory = { file: string; goal: string; understood: UnderstoodGoalView };

type SampleFile = "biology" | "marketing" | "notes" | "school";

/**
 * Files a visitor could attach, each read into the plan it starts. `school` is the class notes
 * for the language's school example goal, so the Solutions row that says that goal shows its file.
 */
export async function getUnderstoodStory(sample: SampleFile): Promise<DemoUnderstoodStory> {
  const [t, language] = await Promise.all([getExtracted("marketing"), getAppLocale()]);

  const samples: Record<SampleFile, { file: string; goal: string; title: string }> = {
    biology: {
      file: t({
        description:
          "The file name of an example document someone attaches to build a study plan, on a public page. Keep the .pdf ending.",
        message: "Cell biology - chapter 4.pdf",
      }),
      goal: t({
        description: "What an example learner wants, written after “I want to”, on a public page.",
        message: "pass my biology test on cells",
      }),
      title: t({
        description: "The title of an example study plan built from a document, on a public page.",
        message: "Cell biology: chapter 4",
      }),
    },
    marketing: {
      file: t({
        description:
          "The file name of an example document someone attaches to build a study plan, on a public page. Keep the .pdf ending.",
        message: "Marketing 101 syllabus.pdf",
      }),
      goal: t({
        description: "What an example learner wants, written after “I want to”, on a public page.",
        message: "keep up with my marketing course",
      }),
      title: t({
        description: "The title of an example study plan built from a document, on a public page.",
        message: "Marketing 101",
      }),
    },
    notes: {
      file: t({
        description:
          "The file name of an example document someone attaches to build a study plan, on a public page. Keep the .pdf ending.",
        message: "Math class notes - percentages.pdf",
      }),
      goal: t({
        description: "What an example learner wants, written after “I want to”, on a public page.",
        message: "keep up with percentages in my math class",
      }),
      title: t({
        description: "The title of an example study plan built from a document, on a public page.",
        message: "Percentages",
      }),
    },
    school: {
      file: t({
        description:
          "The file name of an example document someone attaches to build a study plan, on a public page. Keep the .pdf ending.",
        message: "Linear algebra - lecture notes.pdf",
      }),
      goal: getLocaleExampleSet(language).goals.school,
      title: t({
        description: "The title of an example study plan built from a document, on a public page.",
        message: "Linear algebra",
      }),
    },
  };

  const { file, goal, title } = samples[sample];

  return {
    file,
    goal,
    understood: {
      cutoff: null,
      draft: { displayName: title, kind: "learn", language, prompt: goal, title },
      examDates: [],
      instrumentChoices: [],
      job: null,
      languageAim: null,
      regionChoices: [],
      scriptChoices: [],
      subjectIsDiscipline: false,
    },
  };
}

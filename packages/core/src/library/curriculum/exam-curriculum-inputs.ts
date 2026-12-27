import "server-only";
import { formatExamOutline } from "@zoonk/ai/tasks/curriculum/exam-outline";
import { NO_EXAM_PICKS, listUnchosenSubjects } from "../../exams/choices/exam-choices";
import { usesTools } from "../../plans/_utils/goal-uses-tools";
import { getContentCountryScope } from "../content-country";
import { readTestedLanguage } from "../exams/blueprint-language";
import { toGoalCandidateExams } from "../exams/candidate-exams";
import { loadLearnerBlueprint, readLearnerExamStructure } from "../exams/words/learner-exam";
import { type CurriculumScope } from "./curriculum-scope";
import { toExamOutline } from "./exam-curriculum-outline";
import { type GoalCurriculumInputs } from "./goal-curriculum-inputs";
import { toExamIdentity } from "./shared-graph-prompt";

/**
 * Internal workflow bridge. What a goal on a shared exam gives its curriculum, with no goal: the
 * shared graph never reads a learner's part of it, so the graph is the one the first learner's
 * goal would write. The exam's id stands where a goal's would only name the run's events.
 */
export async function loadExamCurriculumInputs({
  examBlueprintId,
  language,
}: {
  examBlueprintId: string;
  language: string;
}): Promise<{
  inputs: GoalCurriculumInputs;
  /** The subjects nobody sits before picking one of the exam's options. */
  optional: string[];
  scope: CurriculumScope;
} | null> {
  const blueprint = await loadLearnerBlueprint({ examBlueprintId, language, wording: "store" });

  if (!blueprint || blueprint.ownerId || blueprint.visibility !== "public") {
    return null;
  }

  const outline = toExamOutline(blueprint);
  const exams = toGoalCandidateExams({ blueprint, kind: "exam" });
  const examIdentity = toExamIdentity({ details: {}, exams }) ?? blueprint.name;
  const country = getContentCountryScope({ country: blueprint.country, language });
  const targetLanguage = readTestedLanguage(blueprint.structure);
  const structure = readLearnerExamStructure(blueprint);

  return {
    inputs: {
      blueprintReference: { text: formatExamOutline(outline), title: blueprint.name },
      clarifications: [],
      examIdentity,
      exams,
      goal: {
        audience: null,
        contentCountry: country,
        examBlueprintId,
        id: examBlueprintId,
        kind: "exam",
        language,
        prompt: blueprint.name,
        targetLanguage,
        title: blueprint.name,
        userId: "",
      },
      graphPrompt: {
        examBlueprint: outline,
        goal: blueprint.name,
        goalKind: "exam",
        language,
        lessonBudget: null,
        targetLanguage: targetLanguage ?? undefined,
      },
      hasMaterial: false,
      hasPlanGraph: false,
      isGuest: false,
      isInstrumentPlan: false,
      knownSubjects: [],
      ownMaterialTest: false,
      planCourses: [],
      product: null,
      productChecked: true,
      references: [],
      sharedContext: undefined,
      sourceCourse: null,
      startedCourse: null,
      unansweredQuestions: [],
      usesTools: usesTools({ examStructure: structure, kind: "exam" }),
    },
    optional: structure ? [...listUnchosenSubjects({ picks: NO_EXAM_PICKS, structure })] : [],
    scope: {
      audience: null,
      country,
      exams,
      generalGoal: examIdentity,
      language,
      ownerId: null,
      targetLanguage,
      teamId: null,
    },
  };
}

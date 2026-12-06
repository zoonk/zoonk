import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { toSectionCalls } from "@zoonk/ai/tasks/curriculum/_utils/skill-graph-sections";
import {
  type SkillGraphParams,
  type SkillsPart,
} from "@zoonk/ai/tasks/curriculum/skill-graph-calls";
import { applyGraphCoverage } from "@zoonk/core/library/curriculum/add-coverage-skills";
import {
  type CurriculumScope,
  getScopeModel,
} from "@zoonk/core/library/curriculum/curriculum-scope";
import { listExamCourses } from "@zoonk/core/library/curriculum/exam-library-skills";
import { type GoalCurriculumInputs } from "@zoonk/core/library/curriculum/goal-curriculum-inputs";
import {
  addNoticeSections,
  buildNoticeFramePrompt,
  extendNoticeFrame,
  placeNoticeSkills,
  requireNoticeSection,
} from "@zoonk/core/library/curriculum/notice-graph-sections";
import { type GoalSkillGraph } from "@zoonk/core/library/curriculum/save-goal-skills";
import { toScopedGraphPrompt } from "@zoonk/core/library/curriculum/shared-graph-prompt";
import {
  writeSkillGraphFrame,
  writeSkillGraphSection,
} from "@zoonk/core/library/curriculum/write-skill-graph";
import { toContentAnalytics } from "../../_shared/content-analytics";
import { type GoalRunContext } from "../goal-run-context";
import { readGraphCoverage } from "./check-graph-coverage";

export type NoticeGraphParams = Omit<
  SkillGraphParams,
  "examBlueprint" | "findLibrarySkills" | "onSkillNamed"
> & { examBlueprint: NonNullable<SkillGraphParams["examBlueprint"]> };

type NoticeGraphCheck = {
  graph: GoalSkillGraph;
  params: NoticeGraphParams;
  references: GoalCurriculumInputs["references"];
};

export async function prepareGoalNoticeParamsStep({
  context,
  inputs,
  scope,
}: {
  context: GoalRunContext;
  inputs: GoalCurriculumInputs;
  scope: CurriculumScope;
}): Promise<NoticeGraphParams | null> {
  "use step";

  const prompt = toScopedGraphPrompt({ inputs, scope });

  return prompt.examBlueprint
    ? {
        ...prompt,
        analytics: toContentAnalytics({ ...context, scope }),
        examBlueprint: prompt.examBlueprint,
        libraryCourses: scope.ownerId
          ? undefined
          : await listExamCourses({ language: scope.language }),
        model: getScopeModel(scope),
        serviceTier: chooseServiceTier({ wait: "learner" }),
      }
    : null;
}

export async function placeNoticeSkillsStep(input: NoticeGraphCheck) {
  "use step";

  const { data, provenance } = await readGraphCoverage(input);

  return {
    ...placeNoticeSkills({
      coverage: data,
      graph: input.graph,
      outline: input.params.examBlueprint,
    }),
    provenance,
  };
}

export async function extendNoticeFrameStep({
  graph,
  params,
  subjects,
}: Pick<NoticeGraphCheck, "graph" | "params"> & { subjects: readonly string[] }) {
  "use step";

  const { output } = await writeSkillGraphFrame(
    buildNoticeFramePrompt({ graph, outline: params.examBlueprint, params }),
  );

  const frame = extendNoticeFrame({ draft: output, graph, subjects });

  return { batches: toSectionCalls(frame.sections), frame };
}

export async function writeNoticeSectionsStep({
  frame,
  params,
  sections,
}: {
  frame: SkillsPart["frame"];
  params: NoticeGraphParams;
  sections: SkillsPart["sections"];
}) {
  "use step";

  return requireNoticeSection(
    await writeSkillGraphSection({
      params: { ...params, librarySkills: false },
      part: { frame, library: null, sections },
    }),
  );
}

export async function addNoticeSectionsStep(input: Parameters<typeof addNoticeSections>[0]) {
  "use step";

  return addNoticeSections(input);
}

export async function coverNoticeRemainderStep(input: NoticeGraphCheck) {
  "use step";

  const { data, provenance } = await readGraphCoverage(input);

  return {
    ...applyGraphCoverage({
      coverage: data,
      graph: input.graph,
      outline: input.params.examBlueprint,
    }),
    provenance,
  };
}

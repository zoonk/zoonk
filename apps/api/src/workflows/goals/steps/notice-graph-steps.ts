import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { toSectionCalls } from "@zoonk/ai/tasks/curriculum/_utils/skill-graph-sections";
import { type SkillsPart } from "@zoonk/ai/tasks/curriculum/skill-graph-calls";
import {
  type NoticeGraphCheck,
  type NoticeGraphParams,
  checkNoticeSkills,
  coverNoticeRemainder,
} from "@zoonk/core/library/curriculum/check-notice-graph";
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
  requireNoticeSection,
} from "@zoonk/core/library/curriculum/notice-graph-sections";
import { toScopedGraphPrompt } from "@zoonk/core/library/curriculum/shared-graph-prompt";
import {
  writeSkillGraphFrame,
  writeSkillGraphSection,
} from "@zoonk/core/library/curriculum/write-skill-graph";
import { toContentAnalytics } from "@zoonk/core/library/generation/content-analytics";
import { type GoalRunContext } from "../goal-run-context";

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

export async function placeNoticeSkillsStep(input: Parameters<typeof checkNoticeSkills>[0]) {
  "use step";
  return checkNoticeSkills(input);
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

export async function coverNoticeRemainderStep(input: Parameters<typeof coverNoticeRemainder>[0]) {
  "use step";
  return coverNoticeRemainder(input);
}

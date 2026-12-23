import "server-only";
import { type CallWait } from "@zoonk/ai/provider-options";
import { type NameDataParams, generateNamedData } from "@zoonk/ai/tasks/data-tables/name-data";
import { type ItemSetTarget } from "../../lookahead/item-set-targets";
import {
  type ContentAnalytics,
  hasPrivateSkills,
  toContentAnalytics,
} from "../generation/content-analytics";
import { type PrivateScope } from "../private-to";
import { listDataTableLookups } from "./data-table-request";
import { loadLessonDataInput } from "./lesson-data-input";

async function nameData({
  analytics,
  prompt,
  scope,
  wait,
  workflowRunId,
}: {
  analytics?: ContentAnalytics;
  prompt: NameDataParams;
  scope: PrivateScope;
  wait?: CallWait;
  workflowRunId: string;
}) {
  const { data } = await generateNamedData({
    ...prompt,
    analytics: toContentAnalytics({ analytics, scope, workflowRunId }),
    wait,
  });

  return { lookups: listDataTableLookups(data.data), privateInput: prompt.isPrivate };
}

export type LessonDataRequest = {
  analytics?: ContentAnalytics;
  lessonId: string;
  workflowRunId: string;
  wait?: CallWait;
};

export async function nameLessonData({
  analytics,
  lessonId,
  wait,
  workflowRunId,
}: LessonDataRequest) {
  const lesson = await loadLessonDataInput(lessonId);

  if (!lesson) {
    return null;
  }

  return nameData({ analytics, prompt: lesson.prompt, scope: lesson, wait, workflowRunId });
}

export type ItemSetDataRequest = {
  analytics?: ContentAnalytics;
  target: ItemSetTarget;
  workflowRunId: string;
  wait?: CallWait;
};

export async function nameItemSetData({
  analytics,
  target,
  wait,
  workflowRunId,
}: ItemSetDataRequest) {
  const [first] = target.skills;

  if (!first) {
    return null;
  }

  return nameData({
    analytics,
    prompt: {
      country: first.country ?? undefined,
      courseTitle: first.exam?.name ?? first.name,
      examName: first.exam?.name ?? undefined,
      isPrivate: hasPrivateSkills(target.skills),
      language: first.language,
      skills: target.skills.map((skill) => `${skill.name}: ${skill.description}`),
    },
    scope: first,
    wait,
    workflowRunId,
  });
}

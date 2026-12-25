import { type LessonScreen } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";

export function screen({
  activityTemplate = null,
  brief,
  kind,
  skills,
  visual = null,
  visualKind = "none",
}: Partial<LessonScreen> & Pick<LessonScreen, "brief" | "kind" | "skills">): LessonScreen {
  return { activityTemplate, brief, kind, skills, visual, visualKind };
}

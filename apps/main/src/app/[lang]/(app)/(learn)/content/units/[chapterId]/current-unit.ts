import { type getPlanTabPathView } from "@zoonk/core/view-models/plan/get-plan-view";

export function isCurrentUnit({
  chapterId,
  plan,
}: {
  chapterId: string;
  plan: Awaited<ReturnType<typeof getPlanTabPathView>>;
}): boolean {
  if (plan.status !== "ready") {
    return false;
  }

  return plan.view.plan.phases
    .flatMap((phase) => phase.chapters)
    .some((chapter) => chapter.chapterId === chapterId && chapter.state === "current");
}

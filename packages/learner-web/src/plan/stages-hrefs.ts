import { getPlaceHref } from "@zoonk/learn/_components/place-href";
import { type StagesLinks, type StagesScreen } from "@zoonk/learn/stages/stages-screen";
import { getCourseHref } from "../data/courses/course-href";
import { getStageHref } from "../home/stage-param";
import { getPlanFocusTestHref } from "../lib/focus-test/focus-test-href";
import { getFightHref } from "../lib/session/fight-href";

/** All stages, or only one subject's: `subject` is the page's own query. */
export function getStagesHref(subject: string | null) {
  return subject === null ? "/plan" : (`/plan?subject=${encodeURIComponent(subject)}` as const);
}

export function getStagesLinks({
  goalId,
  goalKind,
}: {
  goalId: string;
  goalKind: React.ComponentProps<typeof StagesScreen>["goal"]["kind"];
}): StagesLinks {
  return {
    chapter: (chapterId) =>
      goalKind === "language" ? `/content/units/${chapterId}` : `/content/chapters/${chapterId}`,
    course: getCourseHref,
    exam: goalKind === "exam" ? "/exam" : null,
    focusTest: getPlanFocusTestHref(goalId),
    levelTest: "/level-test",
    place: (place) =>
      getPlaceHref({
        closer: place.kind === "closer" ? place.closer : null,
        isNext: place.isHere,
        links: { fight: getFightHref, learn: getStageHref(null), stage: getStageHref },
        stageId: place.stage.id,
      }),
    placementTest: "/placement-test",
    subject: (key) => `/plan/${encodeURIComponent(key)}`,
    view: getStagesHref,
  };
}

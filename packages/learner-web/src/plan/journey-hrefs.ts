import { type JourneyLinks, type JourneyScreen } from "@zoonk/learn/journey/journey-screen";
import { getCourseHref } from "../data/courses/course-href";
import { getPlanFocusTestHref } from "../lib/focus-test/focus-test-href";

/**
 * The learner's places the Plan lists under "More" once each has something to show. Where the site
 * has mind maps they're always listed: every learner can make maps of their own, whatever the goal.
 */
export type JourneyPlaces = { lessons: boolean };

export function getJourneyLinks({
  brands,
  goalId,
  goalKind,
  lessons,
  mindMaps,
}: JourneyPlaces & {
  brands: string | null;
  mindMaps: string | null;
  goalId: string;
  goalKind: React.ComponentProps<typeof JourneyScreen>["goal"]["kind"];
}): JourneyLinks {
  return {
    brands,
    call: ({ blockId, sessionId }) => `/checkpoint/${blockId}?session=${sessionId}`,
    challenge: (planItemId) => `/challenge/${planItemId}`,
    chapter: (chapterId) =>
      goalKind === "language" ? `/content/units/${chapterId}` : `/content/chapters/${chapterId}`,
    course: getCourseHref,
    exam: goalKind === "exam" ? "/exam" : null,
    focusTest: getPlanFocusTestHref(goalId),
    lessons: lessons ? "/lessons" : null,
    levelTest: "/level-test",
    mindMaps,
    mocks: goalKind === "exam" ? "/mock/new" : null,
    placementTest: "/placement-test",
    subject: (key) => `/plan/${key}`,
  };
}

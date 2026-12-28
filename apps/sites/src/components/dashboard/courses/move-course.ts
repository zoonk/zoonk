import { type BrandAcademy, type TeamCourse } from "@zoonk/core/brands/academy/get-brand-academy";
import { type SeenEdit } from "@zoonk/core/brands/changes/publish-edits";
import { type SortableMove } from "@zoonk/learn/_components/sortable-groups";
import { orderEdit } from "../order-edit";

export type PageCoursesState = Pick<
  BrandAcademy,
  "hidden" | "howTo" | "ideas" | "loose" | "pageId" | "topics"
>;

/** Holds the courses on no topic, where a topic's id would be. */
export const NO_TOPIC = "none";

/** Every list a course can move between: each topic's, then the courses on none. */
export function listTopicCourses({ loose, topics }: PageCoursesState) {
  return [...topics.map(({ courses, id }) => ({ courses, id })), { courses: loose, id: NO_TOPIC }];
}

/** Each list of courses changed, on every topic, on none and in how to use each product. */
export function changeLists(
  state: PageCoursesState,
  change: (courses: TeamCourse[], topicId?: string) => TeamCourse[],
): PageCoursesState {
  return {
    ...state,
    howTo: state.howTo.map((list) => ({ ...list, courses: change(list.courses) })),
    loose: change(state.loose, NO_TOPIC),
    topics: state.topics.map((topic) => ({ ...topic, courses: change(topic.courses, topic.id) })),
  };
}

const toTopicId = (list: string) => (list === NO_TOPIC ? null : list);

/** The page's order with one course beside its new neighbors. On an empty topic it stays where it was. */
function placeAmong(
  ideas: readonly string[],
  { after, before, placeId }: { after?: TeamCourse; before?: TeamCourse; placeId: string },
): string[] {
  const rest = ideas.filter((place) => place !== placeId);

  if (after) {
    return rest.toSpliced(rest.indexOf(after.placeId), 0, placeId);
  }

  return before ? rest.toSpliced(rest.indexOf(before.placeId) + 1, 0, placeId) : [...ideas];
}

/**
 * A course put at a place on a topic. The page keeps its courses in one order whatever topic each is
 * on, so only this one moves there, beside its new neighbor.
 */
export function moveCourse(
  state: PageCoursesState,
  { groupId, id, index }: SortableMove,
): { changesTopic: boolean; edits: SeenEdit[]; moved: PageCoursesState } | null {
  const lists = listTopicCourses(state);
  const from = lists.find(({ courses }) => courses.some((course) => course.id === id));
  const to = lists.find((list) => list.id === groupId);
  const course = from?.courses.find((row) => row.id === id);

  if (!course || !from || !to || !state.pageId) {
    return null;
  }

  const { placeId } = course;
  const others = to.courses.filter((row) => row.id !== id);

  const ideas = placeAmong(state.ideas, {
    after: others[index],
    before: others[index - 1],
    placeId,
  });

  const changesTopic = from.id !== to.id;

  return {
    changesTopic,
    edits: [
      ...(changesTopic
        ? [
            {
              id: placeId,
              model: "AcademyCourse",
              set: { topicId: toTopicId(to.id) },
              was: { topicId: toTopicId(from.id) },
            },
          ]
        : []),
      ...orderEdit({
        id: state.pageId,
        model: "BrandPage",
        op: "setCourses",
        saved: state.ideas,
        wanted: ideas,
      }),
    ],
    moved: changeLists({ ...state, ideas }, (courses, topicId) =>
      topicId === to.id
        ? others.toSpliced(index, 0, course)
        : courses.filter((row) => row.id !== id),
    ),
  };
}

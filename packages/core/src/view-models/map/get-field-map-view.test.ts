import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { learnerSkillFixture } from "@zoonk/testing/fixtures/learner";
import { courseChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY, MS_PER_SECOND } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { signedInCourseGoal } from "../_test-utils/course-goal";
import { getFieldPathMapView } from "./get-field-map-view";

function fadingSkill({
  reviewedAt,
  skillId,
  stability,
  userId,
}: {
  reviewedAt: Date;
  skillId: string;
  stability: number;
  userId: string;
}) {
  return learnerSkillFixture({
    difficulty: 5,
    lastReviewedAt: reviewedAt,
    reps: 2,
    skillId,
    stability,
    state: "learning",
    userId,
  });
}

describe(getFieldPathMapView, () => {
  it("requires a session, the learner's own goal, and says when there's no goal yet", async () => {
    const { goal } = await signedInCourseGoal();

    mockSession(null);

    await expect(getFieldPathMapView()).resolves.toStrictEqual({ status: "unauthorized" });

    const other = await userFixture();
    mockSession(other.id);

    await expect(getFieldPathMapView({ goalId: goal.id })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(getFieldPathMapView()).resolves.toStrictEqual({ status: "noGoal" });
  });

  it("draws every skill by chapter with its state, links and where the learner is", async () => {
    const { chapters, course, skills, user } = await signedInCourseGoal({
      statuses: ["done", "done", "todo", "todo"],
    });

    await learnerSkillFixture({
      lastReviewedAt: new Date(),
      recallDays: 3,
      reps: 4,
      skillId: skills[0]?.id ?? "",
      stability: 30,
      state: "mastered",
      userId: user.id,
    });

    const result = await getFieldPathMapView();
    const map = result.status === "ready" ? result.map : null;

    expect(map?.areas.map((area) => [area.chapterId, area.state, area.current])).toStrictEqual([
      [chapters[0]?.id, "done", false],
      [chapters[1]?.id, "current", true],
    ]);

    expect(map?.areas[0]?.skills.map((skill) => [skill.name, skill.state])).toStrictEqual([
      ["Atom", "mastered"],
      ["Nucleus", "new"],
    ]);

    expect(map?.areas[0]?.skills[1]).toMatchObject({
      description: "Nucleus in one sentence",
      prerequisiteIds: [skills[0]?.id],
    });

    expect(map?.counts).toMatchObject({ mastered: 1, total: 4 });
    expect(map?.courses).toStrictEqual([{ courseId: course.id, title: "Quantum physics" }]);
    expect(map?.areas.every((area) => area.courseId === course.id)).toBe(true);
    expect(map?.next).toBeNull();
  });

  it("lists fading skills most faded first, equals in plan order, and leads with them for a refresh goal", async () => {
    const { skills, user } = await signedInCourseGoal({
      details: { purpose: "refresh" },
      statuses: ["done", "done", "done", "todo"],
    });

    const testedAt = Date.now() - 20 * MS_PER_DAY;

    await Promise.all(
      skills
        .slice(0, 3)
        .map((skill, index) =>
          fadingSkill({
            reviewedAt: new Date(testedAt - index * MS_PER_SECOND),
            skillId: skill.id,
            stability: skill.name === "Orbital" ? 1 : 2,
            userId: user.id,
          }),
        ),
    );

    const result = await getFieldPathMapView();
    const refresh = result.status === "ready" ? result.map.refresh : null;

    expect(refresh?.emphasized).toBe(true);

    expect(refresh?.skills.map((skill) => skill.name)).toStrictEqual([
      "Orbital",
      "Atom",
      "Nucleus",
    ]);

    expect(refresh?.skills.every((skill) => (skill.retrievability ?? 1) < 0.9)).toBe(true);
  });

  it("suggests the next level and the other courses once every lesson is done", async () => {
    const { chapters, course, goal } = await signedInCourseGoal({
      statuses: ["done", "done", "testedOut", "done"],
    });

    const organization = await organizationFixture();

    const other = await courseFixture({
      organizationId: organization.id,
      title: "Math for physics",
      visibility: "public",
    });

    await courseChapterFixture({
      chapterId: chapters[1]?.id ?? "",
      courseId: other.id,
      level: "overview",
    });

    const result = await getFieldPathMapView({ goalId: goal.id });
    const map = result.status === "ready" ? result.map : null;

    expect(map?.next).toStrictEqual({
      nextLevel: {
        chapterCount: 1,
        courseId: course.id,
        level: "beginner",
        title: "Quantum physics",
      },
      related: [
        {
          brandSlug: expect.any(String),
          courseId: other.id,
          courseSlug: other.slug,
          title: "Math for physics",
        },
      ],
    });

    expect(map?.areas.map((area) => area.courseId)).toStrictEqual([course.id, course.id]);
  });
});

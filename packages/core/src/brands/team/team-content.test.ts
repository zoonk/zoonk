import { randomUUID } from "node:crypto";
import { type Filter, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { brandFixture } from "@zoonk/testing/fixtures/products";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import {
  FILE,
  SECRET,
  findWordsKept,
  studied,
  teamCourse,
} from "../courses/_test-utils/team-course";
import { createTeamCourse } from "../courses/create-team-course";
import { startTeamCourse } from "../courses/start-team-course";
import { deleteTeamContent, moveTeamContent } from "./team-content";

async function countTeamContent(organizationId: string) {
  const own = { organizationId, visibility: "private" } satisfies Filter<"sources">;

  const counts = await Promise.all([
    db.$count(tables.brandDocuments, matching.brandDocuments({ audience: "team", organizationId })),
    db.$count(tables.sources, matching.sources(own)),
    db.$count(tables.courses, matching.courses(own)),
    db.$count(tables.chapters, matching.chapters(own)),
    db.$count(tables.lessons, matching.lessons(own)),
    db.$count(tables.skills, matching.skills(own)),
  ]);

  return counts.reduce((total, count) => total + count, 0);
}

const move = (input: Parameters<typeof moveTeamContent>[1]) =>
  db.transaction((tx) => moveTeamContent(tx, input));

const NAME = { language: "en", title: "Lend a bike" };

/** A team whose page went to someone else, who then made a course of the same name. */
async function handedOver() {
  const { answer, organizationId, owner } = await teamCourse();
  const [hidden, other] = await Promise.all([brandFixture(), brandFixture()]);
  await signInAs(owner);
  await startTeamCourse({ courseId: answer.courseId, organizationId });

  const had = await countTeamContent(organizationId);
  const tags = await move({ from: organizationId, hides: true, to: hidden.id });
  const left = await countTeamContent(organizationId);

  const newer = await createTeamCourse({ ...NAME, organizationId, userId: owner.id });
  return { answer, had, hidden, left, newer, organizationId, other, owner, tags };
}

describe(moveTeamContent, () => {
  it("leaves the next team nothing, even under the same names, and drops every cached copy", async () => {
    const { answer, had, hidden, left, newer, organizationId, owner, tags } = await handedOver();

    expect(had).toBeGreaterThan(5);
    expect(left).toBe(0);
    await expect(countTeamContent(hidden.id)).resolves.toBe(had);
    expect(newer).not.toBe(answer.courseId);

    expect(tags).toStrictEqual(
      expect.arrayContaining([
        `course:${answer.courseId}`,
        `library-chapter:${answer.chapterId}`,
        ...answer.lessonIds.map((id) => `library-lesson:${id}`),
      ]),
    );

    await expect(db.query.goals.findFirst({ where: { userId: owner.id } })).resolves.toMatchObject({
      organizationId: hidden.id,
      status: "archived",
    });

    await expect(
      db.$count(tables.contentFixes, eq(tables.contentFixes.organizationId, organizationId)),
    ).resolves.toBe(0);
  });

  it("gives all of it back, and none of the newer team's", async () => {
    const { answer, had, hidden, newer, organizationId, other, owner } = await handedOver();

    await move({ from: organizationId, hides: true, to: other.id });
    await move({ from: hidden.id, hides: false, to: organizationId });

    await expect(countTeamContent(organizationId)).resolves.toBe(had);
    await expect(countTeamContent(hidden.id)).resolves.toBe(0);

    await expect(db.query.courses.findFirst({ where: { id: newer } })).resolves.toMatchObject({
      organizationId: other.id,
    });

    await expect(db.query.goals.findFirst({ where: { userId: owner.id } })).resolves.toMatchObject({
      organizationId,
      primaryCourseId: answer.courseId,
      status: "paused",
    });
  });
});

describe("a team's plans when its page comes back", () => {
  it("are archived, completed or paused as their learners left them", async () => {
    const { answer, organizationId, owner } = await teamCourse();
    const hidden = await brandFixture();
    await db.insert(tables.brandHandovers).values({ hiddenId: hidden.id, organizationId });
    const plan = { organizationId, primaryCourseId: answer.courseId, userId: owner.id };

    const goals = await Promise.all(
      (["active", "archived", "completed"] as const).map((status) =>
        goalFixture({ ...plan, status }),
      ),
    );

    await move({ from: organizationId, hides: true, to: hidden.id });
    await move({ from: hidden.id, hides: false, to: organizationId });

    const back = await db.query.goals.findMany({ where: { organizationId } });
    const statusOf = new Map(back.map(({ id, status }) => [id, status]));

    expect(goals.map(({ id }) => statusOf.get(id))).toStrictEqual([
      "paused",
      "archived",
      "completed",
    ]);
  });
});

describe("someone who isn't back when the page is", () => {
  it("gets none of the team's words back either", async () => {
    const { answer, organizationId, teammate } = await teamCourse();
    const hidden = await brandFixture();
    const [lessonId = ""] = answer.lessonIds;
    const { id: stepId } = await libraryStepFixture({ lessonId });
    const userId = teammate.user.id;

    await signInAs(teammate.user);
    await startTeamCourse({ courseId: answer.courseId, organizationId });
    await studied({ chapterId: answer.chapterId, lessonId, stepId, userId });

    await move({ from: organizationId, hides: true, to: hidden.id });
    await db.delete(tables.members).where(eq(tables.members.id, teammate.member.id));
    await move({ from: hidden.id, hides: false, to: organizationId });

    await expect(findWordsKept({ userId, words: SECRET })).resolves.toStrictEqual([]);
  });
});

describe(deleteTeamContent, () => {
  it("leaves no trace of it once the time to undo is over", async () => {
    const { answer, hidden, organizationId } = await handedOver();
    const { id: userId } = await userFixture();

    const handover = foundRow(
      await db
        .insert(tables.brandHandovers)
        .values({ hiddenId: hidden.id, organizationId })
        .returning(),
    );

    await Promise.all([
      db
        .insert(tables.brandHandoverPeople)
        .values({ handoverId: handover.id, role: "member", userId }),
      db
        .insert(tables.savedLessons)
        .values({
          goalId: randomUUID(),
          lessonId: answer.lessonIds[0] ?? "",
          title: SECRET,
          userId,
        }),
    ]);

    const { files } = await db.transaction((tx) => deleteTeamContent(tx, hidden.id));

    expect(files).toStrictEqual([FILE]);
    await expect(findWordsKept({ userId, words: SECRET })).resolves.toStrictEqual([]);
    await expect(countTeamContent(hidden.id)).resolves.toBe(0);

    await expect(db.$count(tables.goals, eq(tables.goals.organizationId, hidden.id))).resolves.toBe(
      0,
    );

    await expect(
      db.$count(
        tables.sources,
        matching.sources({ extractedText: SECRET, organizationId: hidden.id }),
      ),
    ).resolves.toBe(0);

    await expect(
      db.$count(tables.courses, matching.courses({ organizationId, visibility: "public" })),
    ).resolves.toBeGreaterThan(0);
  });
});

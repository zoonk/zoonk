import { randomUUID } from "node:crypto";
import { countRows, found, prisma } from "@zoonk/db";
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
  const own = { organizationId, visibility: "private" } as const;

  const counts = await Promise.all([
    countRows(prisma.orm.public.BrandDocument.where({ audience: "team", organizationId })),
    countRows(prisma.orm.public.Source.where(own)),
    countRows(prisma.orm.public.Course.where(own)),
    countRows(prisma.orm.public.Chapter.where(own)),
    countRows(prisma.orm.public.Lesson.where(own)),
    countRows(prisma.orm.public.Skill.where(own)),
  ]);

  return counts.reduce((total, count) => total + count, 0);
}

const move = (input: Parameters<typeof moveTeamContent>[1]) =>
  prisma.transaction((tx) => moveTeamContent(tx, input));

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

    await expect(prisma.orm.public.Goal.where({ userId: owner.id }).first()).resolves.toMatchObject(
      { organizationId: hidden.id, status: "archived" },
    );

    await expect(countRows(prisma.orm.public.ContentFix.where({ organizationId }))).resolves.toBe(
      0,
    );
  });

  it("gives all of it back, and none of the newer team's", async () => {
    const { answer, had, hidden, newer, organizationId, other, owner } = await handedOver();

    await move({ from: organizationId, hides: true, to: other.id });
    await move({ from: hidden.id, hides: false, to: organizationId });

    await expect(countTeamContent(organizationId)).resolves.toBe(had);
    await expect(countTeamContent(hidden.id)).resolves.toBe(0);

    await expect(prisma.orm.public.Course.where({ id: newer }).first()).resolves.toMatchObject({
      organizationId: other.id,
    });

    await expect(prisma.orm.public.Goal.where({ userId: owner.id }).first()).resolves.toMatchObject(
      { organizationId, primaryCourseId: answer.courseId, status: "paused" },
    );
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
    await found(prisma.orm.public.Member.where({ id: teammate.member.id }).deleteAll());
    await move({ from: hidden.id, hides: false, to: organizationId });

    await expect(findWordsKept({ userId, words: SECRET })).resolves.toStrictEqual([]);
  });
});

describe(deleteTeamContent, () => {
  it("leaves no trace of it once the time to undo is over", async () => {
    const { answer, hidden, organizationId } = await handedOver();
    const { id: userId } = await userFixture();

    await Promise.all([
      prisma.transaction(async (tx) => {
        const handover = await tx.orm.public.BrandHandover.create({
          hiddenId: hidden.id,
          organizationId,
        });

        await tx.orm.public.BrandHandoverPerson.create({
          handoverId: handover.id,
          role: "member",
          userId,
        });
      }),
      prisma.orm.public.SavedLesson.create({
        goalId: randomUUID(),
        lessonId: answer.lessonIds[0] ?? "",
        title: SECRET,
        userId,
      }),
    ]);

    const { files } = await prisma.transaction((tx) => deleteTeamContent(tx, hidden.id));

    expect(files).toStrictEqual([FILE]);
    await expect(findWordsKept({ userId, words: SECRET })).resolves.toStrictEqual([]);
    await expect(countTeamContent(hidden.id)).resolves.toBe(0);

    await expect(
      countRows(prisma.orm.public.Goal.where({ organizationId: hidden.id })),
    ).resolves.toBe(0);

    await expect(
      countRows(
        prisma.orm.public.Source.where({ extractedText: SECRET, organizationId: hidden.id }),
      ),
    ).resolves.toBe(0);

    await expect(
      countRows(prisma.orm.public.Course.where({ organizationId, visibility: "public" })),
    ).resolves.toBeGreaterThan(0);
  });
});

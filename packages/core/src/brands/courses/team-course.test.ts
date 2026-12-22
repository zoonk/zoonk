import { answerBrandProblem } from "@zoonk/ai/tasks/brands/answer-brand-problem";
import { prisma } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it, vi } from "vitest";
import { approveOnZoonk, brandMemberFixture, signInAs } from "../../_test-utils/brand-member";
import { loadLessonDocuments } from "../../library/lessons/_utils/lesson-sources";
import { answerInSteps, mockAnswer } from "../problems/_test-utils/company-requests";
import { createAnswerCourse } from "../problems/answer-course";
import { startTeamCourse } from "./start-team-course";

const SECRET = "Loaner bikes over 900 euros need two initials on the green slip.";

/** A company with a private document and the course its team asked for, its lessons named. */
async function teamCourse() {
  const { organization, owner } = await brandSiteFixture();
  const organizationId = organization.id;

  const [source, teammate] = await Promise.all([
    sourceFixture({ extractedText: SECRET, organizationId, visibility: "private" }),
    brandMemberFixture({ organizationId, role: "member" }),
    prisma.subscription.create({
      data: { plan: "brand", referenceId: organizationId, status: "active" },
    }),
  ]);

  await prisma.brandDocument.create({
    data: {
      audience: "team",
      organizationId,
      origin: "upload",
      sources: { create: { sourceId: source.id } },
      title: "Workshop playbook.pdf",
    },
  });

  const target = { id: crypto.randomUUID(), kind: "team" } as const;

  await prisma.$transaction((tx) =>
    createAnswerCourse({
      asked: {
        language: "en",
        need: { summary: "Lend a bike", title: "Lend a bike" },
        organizationId,
        ownerId: null,
        products: [],
        provenance: null,
        teamId: organizationId,
      },
      target,
      tx,
    }),
  );

  mockAnswer(2);
  const answer = await answerInSteps(target);
  return { answer, organizationId, owner, teammate };
}

describe(startTeamCourse, () => {
  it("writes from the team's documents, for the team alone", async () => {
    const { answer, organizationId } = await teamCourse();

    const { material, sources } = await loadLessonDocuments({
      chapterId: answer.chapterId,
      courseId: answer.courseId,
      lessonId: answer.lessonIds[0] ?? "",
      query: "Lend a bike",
    });

    expect([...material, ...sources].map((page) => page.text)).toStrictEqual([SECRET]);
    expect(JSON.stringify(vi.mocked(answerBrandProblem).mock.lastCall)).toContain(SECRET);

    expect(vi.mocked(answerBrandProblem).mock.lastCall?.[0].analytics).toMatchObject({
      contentScope: "personal",
    });

    const team = { organizationId, ownerId: null, visibility: "private" };

    const [course, chapter, lessons, skills] = await Promise.all([
      prisma.course.findUniqueOrThrow({ where: { id: answer.courseId } }),
      prisma.chapter.findUniqueOrThrow({ where: { id: answer.chapterId } }),
      prisma.lesson.findMany({ where: { id: { in: answer.lessonIds } } }),
      prisma.skill.findMany({
        where: { lessons: { some: { lessonId: { in: answer.lessonIds } } } },
      }),
    ]);

    expect(course).toMatchObject({ organizationId, userId: null, visibility: "private" });

    const written = [chapter, ...lessons, ...skills].map((row) => ({
      organizationId: row.organizationId,
      ownerId: row.ownerId,
      visibility: row.visibility,
    }));

    expect(written).toStrictEqual(Array.from({ length: 5 }, () => team));
  });

  it("opens for its members only", async () => {
    const { answer, organizationId, teammate } = await teamCourse();
    const elsewhere = await brandSiteFixture();
    const input = { courseId: answer.courseId, organizationId };

    await signInAs(elsewhere.owner);

    await expect(startTeamCourse(input)).resolves.toStrictEqual({ status: "notFound" });

    await signInAs(teammate.user);
    const started = await startTeamCourse(input);

    expect(started).toMatchObject({ status: "created" });

    await expect(startTeamCourse(input)).resolves.toMatchObject({
      goal: "goal" in started ? started.goal : null,
      status: "existing",
    });
  });

  it("is gone the moment someone leaves, for them alone", async () => {
    const { answer, organizationId, owner, teammate } = await teamCourse();
    const input = { courseId: answer.courseId, organizationId };

    await signInAs(owner);
    await startTeamCourse(input);
    await signInAs(teammate.user);
    await startTeamCourse(input);

    await expect(
      approveOnZoonk({
        action: { input: { memberId: teammate.member.id }, kind: "removeMember" },
        organizationId,
        owner,
      }),
    ).resolves.toMatchObject({ status: "done" });

    await expect(prisma.goal.findMany({ where: { organizationId } })).resolves.toMatchObject([
      { userId: owner.id },
    ]);

    await signInAs(teammate.user);

    await expect(startTeamCourse(input)).resolves.toStrictEqual({ status: "notFound" });
  });
});

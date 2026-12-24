import { randomUUID } from "node:crypto";
import { countRows, prisma } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { createLearner } from "./_test-utils/learner-data";
import { linkGuestAccount } from "./link-guest-account";

describe("guest private course linking", () => {
  it("allocates free destination slugs and keeps course IDs and plan references when both owners use the same slug", async () => {
    const [accountId, guestId] = await Promise.all([
      createLearner({ isAnonymous: false }),
      createLearner({ isAnonymous: true }),
    ]);

    const courseData = {
      language: "en",
      normalizedTitle: "acme approval workflow",
      slug: "acme-approval-workflow",
      title: "Acme approval workflow",
      visibility: "private" as const,
    };

    const [accountCourse, guestCourse, freeCourse] = await Promise.all([
      prisma.orm.public.Course.create({ ...courseData, userId: accountId }),
      prisma.orm.public.Course.create({ ...courseData, userId: guestId }),
      prisma.orm.public.Course.create({
        ...courseData,
        slug: "acme-approval-workflow-3",
        userId: guestId,
      }),
      prisma.orm.public.Course.create({
        ...courseData,
        slug: "acme-approval-workflow-2",
        userId: accountId,
      }),
    ]);

    const chapter = await prisma.orm.public.Chapter.create({
      description: "One internal approval process",
      homeCourseId: guestCourse.id,
      identityKey: `guest-course-${randomUUID()}`,
      language: "en",
      level: "beginner",
      model: "test",
      normalizedTitle: "approval",
      ownerId: guestId,
      promptVersion: "test",
      runId: "test",
      slug: "approval",
      title: "Approval",
      visibility: "private",
    });

    const goal = await prisma.orm.public.Goal.create({
      displayName: "Internal approvals",
      kind: "learn",
      language: "en",
      primaryCourseId: guestCourse.id,
      prompt: "Learn our approval process",
      subjectIsDiscipline: false,
      title: "Internal approvals",
      userId: guestId,
    });

    const plan = await prisma.orm.public.Plan.include("items").create({
      goalId: goal.id,
      graph: { courseId: guestCourse.id },
      items: (items) =>
        items.create([
          { chapterId: chapter.id, kind: "checkpoint", position: 0, titleSnapshot: "Approval" },
        ]),
    });

    await linkGuestAccount({ account: { id: accountId }, guestUserId: guestId });

    await expect(
      prisma.orm.public.Course.where({ id: guestCourse.id }).firstOrThrow(),
    ).resolves.toMatchObject({ slug: "acme-approval-workflow-4", userId: accountId });

    await expect(
      prisma.orm.public.Course.where({ id: accountCourse.id }).firstOrThrow(),
    ).resolves.toMatchObject({ slug: courseData.slug, userId: accountId });

    await expect(
      prisma.orm.public.Course.where({ id: freeCourse.id }).firstOrThrow(),
    ).resolves.toMatchObject({ slug: "acme-approval-workflow-3", userId: accountId });

    await expect(
      prisma.orm.public.Goal.where({ id: goal.id }).firstOrThrow(),
    ).resolves.toMatchObject({ primaryCourseId: guestCourse.id, userId: accountId });

    await expect(
      prisma.orm.public.Chapter.where({ id: chapter.id }).firstOrThrow(),
    ).resolves.toMatchObject({ homeCourseId: guestCourse.id, ownerId: accountId });

    await expect(
      prisma.orm.public.Plan.where({ id: plan.id }).include("items").firstOrThrow(),
    ).resolves.toMatchObject({
      graph: plan.graph,
      items: [expect.objectContaining({ chapterId: chapter.id, id: plan.items[0]?.id })],
    });

    await expect(countRows(prisma.orm.public.Course.where({ userId: accountId }))).resolves.toBe(4);
    await expect(prisma.orm.public.User.where({ id: guestId }).first()).resolves.toBeNull();
  });

  it("serializes concurrent guest transfers into the same course home", async () => {
    const [accountId, firstGuestId, secondGuestId] = await Promise.all([
      createLearner({ isAnonymous: false }),
      createLearner({ isAnonymous: true }),
      createLearner({ isAnonymous: true }),
    ]);

    const data = {
      language: "en",
      normalizedTitle: "internal approvals",
      slug: "internal-approvals",
      title: "Internal approvals",
      visibility: "private" as const,
    };

    await Promise.all([
      prisma.orm.public.Course.create({ ...data, userId: accountId }),
      prisma.orm.public.Course.create({ ...data, userId: firstGuestId }),
      prisma.orm.public.Course.create({ ...data, userId: secondGuestId }),
    ]);

    await Promise.all([
      linkGuestAccount({ account: { id: accountId }, guestUserId: firstGuestId }),
      linkGuestAccount({ account: { id: accountId }, guestUserId: secondGuestId }),
    ]);

    const courses = await prisma.orm.public.Course.where({ userId: accountId })
      .orderBy((row) => row.slug.asc())
      .all();

    expect(courses.map((course) => course.slug)).toStrictEqual([
      "internal-approvals",
      "internal-approvals-2",
      "internal-approvals-3",
    ]);

    await expect(
      countRows(prisma.orm.public.User.where((row) => row.id.in([firstGuestId, secondGuestId]))),
    ).resolves.toBe(0);
  });
});

import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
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
      db
        .insert(tables.courses)
        .values({ ...courseData, userId: accountId })
        .returning()
        .then(foundRow),
      db
        .insert(tables.courses)
        .values({ ...courseData, userId: guestId })
        .returning()
        .then(foundRow),
      db
        .insert(tables.courses)
        .values({ ...courseData, slug: "acme-approval-workflow-3", userId: guestId })
        .returning()
        .then(foundRow),
      db
        .insert(tables.courses)
        .values({ ...courseData, slug: "acme-approval-workflow-2", userId: accountId })
        .returning()
        .then(foundRow),
    ]);

    const chapter = foundRow(
      await db
        .insert(tables.chapters)
        .values({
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
        })
        .returning(),
    );

    const goal = foundRow(
      await db
        .insert(tables.goals)
        .values({
          displayName: "Internal approvals",
          kind: "learn",
          language: "en",
          primaryCourseId: guestCourse.id,
          prompt: "Learn our approval process",
          subjectIsDiscipline: false,
          title: "Internal approvals",
          userId: guestId,
        })
        .returning(),
    );

    const plan = await db
      .insert(tables.plans)
      .values({ goalId: goal.id, graph: { courseId: guestCourse.id } })
      .returning()
      .then(foundRow);

    const planItem = await db
      .insert(tables.planItems)
      .values({
        chapterId: chapter.id,
        kind: "checkpoint",
        planId: plan.id,
        position: 0,
        titleSnapshot: "Approval",
      })
      .returning()
      .then(foundRow);

    await linkGuestAccount({ account: { id: accountId }, guestUserId: guestId });

    await expect(
      db.query.courses.findFirst({ where: { id: guestCourse.id } }).then(foundRow),
    ).resolves.toMatchObject({ slug: "acme-approval-workflow-4", userId: accountId });

    await expect(
      db.query.courses.findFirst({ where: { id: accountCourse.id } }).then(foundRow),
    ).resolves.toMatchObject({ slug: courseData.slug, userId: accountId });

    await expect(
      db.query.courses.findFirst({ where: { id: freeCourse.id } }).then(foundRow),
    ).resolves.toMatchObject({ slug: "acme-approval-workflow-3", userId: accountId });

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ primaryCourseId: guestCourse.id, userId: accountId });

    await expect(
      db.query.chapters.findFirst({ where: { id: chapter.id } }).then(foundRow),
    ).resolves.toMatchObject({ homeCourseId: guestCourse.id, ownerId: accountId });

    await expect(
      db.query.plans.findFirst({ where: { id: plan.id }, with: { items: true } }).then(foundRow),
    ).resolves.toMatchObject({
      graph: plan.graph,
      items: [expect.objectContaining({ chapterId: chapter.id, id: planItem.id })],
    });

    await expect(db.$count(tables.courses, eq(tables.courses.userId, accountId))).resolves.toBe(4);
    await expect(db.query.users.findFirst({ where: { id: guestId } })).resolves.toBeUndefined();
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
      db.insert(tables.courses).values({ ...data, userId: accountId }),
      db.insert(tables.courses).values({ ...data, userId: firstGuestId }),
      db.insert(tables.courses).values({ ...data, userId: secondGuestId }),
    ]);

    await Promise.all([
      linkGuestAccount({ account: { id: accountId }, guestUserId: firstGuestId }),
      linkGuestAccount({ account: { id: accountId }, guestUserId: secondGuestId }),
    ]);

    const courses = await db.query.courses.findMany({
      orderBy: { slug: "asc" },
      where: { userId: accountId },
    });

    expect(courses.map((course) => course.slug)).toStrictEqual([
      "internal-approvals",
      "internal-approvals-2",
      "internal-approvals-3",
    ]);

    await expect(
      db.$count(tables.users, matching.users({ id: { in: [firstGuestId, secondGuestId] } })),
    ).resolves.toBe(0);
  });
});

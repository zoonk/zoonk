import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { approveBrandChanges } from "../../brands/changes/decide-brand-changes";
import { publishBrandChanges } from "../../brands/changes/publish-brand-changes";
import { signedInAs } from "../_test-utils/sign-in";
import { subscribe } from "../_test-utils/teams-plan";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";

function toCourse(attrs: Record<string, unknown> = {}) {
  return {
    create: {
      chapters: [
        {
          description: "What to offer, by day.",
          lessons: [{ description: "Which day counts.", title: "The day decides" }],
          title: "Refunds",
        },
      ],
      description: "Give a refund the way we do.",
      language: "en",
      title: "Refunds after 30 days",
      ...attrs,
    },
    model: "Course",
  };
}

async function publish(world: TeamsWorld, change: unknown, persona: Persona = "writer") {
  return world.as(persona, () =>
    publishBrandChanges({
      input: { fixes: [{ changes: [change] }] },
      organizationId: world.organizationId,
    }),
  );
}

async function readTraining({ db }: TeamsWorld, title = "Refunds after 30 days") {
  return db.teamsTraining.findFirst({
    include: { editions: { orderBy: { language: "asc" } } },
    orderBy: { createdAt: "desc" },
    where: { editions: { some: {} }, title },
  });
}

async function payingWorld() {
  const world = await makeTeamsWorld();
  await subscribe(world.organizationId);
  return world;
}

describe("a team's course, changed through the engine every company shares", () => {
  it("is made private with its training as a draft, though nobody said who it's for", async () => {
    const world = await payingWorld();

    await expect(publish(world, toCourse())).resolves.toMatchObject({
      fixes: [{ status: "applied" }],
      status: "published",
    });

    const training = await readTraining(world);

    expect(training).toMatchObject({
      editions: [{ language: "en", readyAt: null }],
      keeperId: world.people.writer.id,
      state: "draft",
    });

    const courseId = training?.editions[0]?.courseId ?? "";

    const [course, lessons] = await Promise.all([
      prisma.course.findUniqueOrThrow({ where: { id: courseId } }),
      prisma.lesson.findMany({ where: { homeChapter: { homeCourseId: courseId } } }),
    ]);

    expect(course).toMatchObject({ isPublished: false, visibility: "private" });
    expect(lessons).toMatchObject([{ visibility: "private" }]);
  });

  it("can't be public, a product's or an answer to a customer", async () => {
    const world = await payingWorld();

    const answers = await Promise.all([
      publish(world, toCourse({ audience: "public" })),
      publish(world, { id: world.organizationId, model: "Organization", set: { name: "Finch" } }),
      publish(world, {
        create: { audience: "public", url: "https://finch.example" },
        model: "BrandDocument",
      }),
    ]);

    expect(answers.map(({ status }) => status)).toStrictEqual(["invalid", "invalid", "invalid"]);
    await expect(readTraining(world)).resolves.toBeNull();
  });

  it("joins the training it says in another language, once, and never another company's", async () => {
    const [world, other] = await Promise.all([payingWorld(), payingWorld()]);
    await Promise.all([publish(world, toCourse()), publish(other, toCourse())]);
    const [training, theirs] = await Promise.all([readTraining(world), readTraining(other)]);
    const spanish = { language: "es", title: "Reembolsos después de 30 días" };

    const forged = await publish(world, toCourse({ ...spanish, trainingId: theirs?.id }));
    const joined = await publish(world, toCourse({ ...spanish, trainingId: training?.id }));
    const again = await publish(world, toCourse({ ...spanish, trainingId: training?.id }));

    expect([forged, joined, again].map(({ status }) => status)).toStrictEqual([
      "invalid",
      "published",
      "invalid",
    ]);

    const now = await readTraining(world);

    expect(now?.editions).toMatchObject([
      { behindSince: null, language: "en" },
      { behindSince: null, language: "es" },
    ]);

    await expect(world.db.teamsTraining.count({ where: { title: spanish.title } })).resolves.toBe(
      0,
    );
  });

  it("marks the other languages when one changes", async () => {
    const world = await payingWorld();
    await publish(world, toCourse());
    const training = await readTraining(world);
    await publish(world, toCourse({ language: "es", trainingId: training?.id }));

    const english = training?.editions[0];

    await publish(world, {
      id: english?.courseId,
      model: "Course",
      set: { description: "Give a refund the new way." },
    });

    const now = await readTraining(world);

    expect(now?.editions).toMatchObject([
      { behindSince: null, language: "en" },
      { behindSince: expect.any(Date), language: "es" },
    ]);
  });

  it("goes with its course, unless somebody at the company has it", async () => {
    const world = await payingWorld();
    await publish(world, toCourse());
    const training = await readTraining(world);
    const archive = { archive: true, id: training?.editions[0]?.courseId, model: "Course" };

    const [work] = await world.db.teamsWork.createManyAndReturn({
      data: [
        {
          assignmentId: world.refunds.assignmentId,
          kind: "training",
          personId: world.people.carla.id,
          trainingId: training?.id,
        },
      ],
    });

    await expect(publish(world, archive)).resolves.toMatchObject({ status: "invalid" });

    await world.db.teamsWork.deleteMany({ where: { id: work?.id } });

    await expect(publish(world, archive)).resolves.toMatchObject({ status: "published" });
    await expect(readTraining(world)).resolves.toMatchObject({ state: "retired" });
  });

  it("is changed by whoever writes or runs it, and by nobody else", async () => {
    const world = await payingWorld();
    const outsider = await userFixture();
    const personas: Persona[] = ["nina", "leo", "former", "waiting"];

    const refused = await Promise.all(
      personas.map((persona) => publish(world, toCourse(), persona)),
    );

    const stranger = await signedInAs(outsider.id, () =>
      publishBrandChanges({
        input: { fixes: [{ changes: [toCourse()] }] },
        organizationId: world.organizationId,
      }),
    );

    expect([...refused, stranger].map(({ status }) => status)).toStrictEqual([
      "forbidden",
      "forbidden",
      "notFound",
      "notFound",
      "notFound",
    ]);
  });

  it("is never approved on a public page's way in", async () => {
    const world = await payingWorld();

    await expect(
      world.as("victor", () =>
        approveBrandChanges({
          batchId: randomUUID(),
          fixIds: [randomUUID()],
          organizationId: world.organizationId,
          reviewed: "x",
        }),
      ),
    ).resolves.toStrictEqual({ status: "notFound" });
  });
});

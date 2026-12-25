import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { approveBrandChanges } from "../../brands/changes/decide-brand-changes";
import { listBrandChanges } from "../../brands/changes/list-brand-changes";
import { publishBrandChanges } from "../../brands/changes/publish-brand-changes";
import { getBrandLesson } from "../../brands/courses/get-brand-lesson";
import { startPaying } from "../_test-utils/paying-team";
import { signedInAs } from "../_test-utils/sign-in";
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
      title: "Refund a late order",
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

async function readTraining({ db: client }: TeamsWorld, title = "Refund a late order") {
  return client.query.teamsTrainings.findFirst({
    orderBy: { createdAt: "desc" },
    where: { editions: true, title },
    with: { editions: { orderBy: { language: "asc" } } },
  });
}

async function payingWorld() {
  const world = await makeTeamsWorld();
  await startPaying(world);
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
      db.query.courses.findFirst({ where: { id: courseId } }).then(foundRow),
      db.query.lessons.findMany({ where: { homeChapter: { homeCourseId: courseId } } }),
    ]);

    expect(course).toMatchObject({ isPublished: false, visibility: "private" });
    expect(lessons).toMatchObject([{ visibility: "private" }]);
  });

  it("says who changed it by the name on the company's list, never by their account's", async () => {
    const world = await payingWorld();
    const { organizationId, people, refunds } = world;
    const lessonId = refunds.lessons[0]?.id ?? "";

    // As the account of somebody who joined with a link and logged in with a code.
    await db
      .update(tables.users)
      .set({ name: "" })
      .where(eq(tables.users.id, people.writer.userId));

    await expect(
      publish(world, { id: lessonId, model: "Lesson", set: { description: "Which day counts." } }),
    ).resolves.toMatchObject({ status: "published" });

    const [opened, listed] = await world.as("maya", () =>
      Promise.all([
        getBrandLesson({ lessonId, organizationId }),
        listBrandChanges({ organizationId, show: "history" }),
      ]),
    );

    const proposer = { image: null, name: "Aisha Bello" };

    expect(opened).toMatchObject({ lesson: { history: [{ proposer }] } });
    expect(listed).toMatchObject({ changes: [{ decider: proposer.name, proposer }] });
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
    await expect(readTraining(world)).resolves.toBeUndefined();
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

    await expect(
      world.db.$count(tables.teamsTrainings, eq(tables.teamsTrainings.title, spanish.title)),
    ).resolves.toBe(0);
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

  it("is taken from whoever hasn't started it once whoever runs the company archives it", async () => {
    const world = await payingWorld();
    const { db: client, people } = world;
    await publish(world, toCourse());
    const training = foundRow(await readTraining(world));
    const trainingId = training.id;
    const archive = { archive: true, id: training?.editions[0]?.courseId, model: "Course" };

    await client
      .update(tables.teamsTrainings)
      .set({ state: "ready" })
      .where(eq(tables.teamsTrainings.id, trainingId));

    const assignment = foundRow(
      await client
        .insert(tables.teamsAssignments)
        .values({ kind: "training", trainingId })
        .returning(),
    );

    const given = { assignmentId: assignment.id };

    await client
      .insert(tables.teamsAssignmentTargets)
      .values([people.carla, people.nina].map(({ id: personId }) => ({ ...given, personId })));

    await client.insert(tables.teamsWorks).values([
      { ...given, kind: "training", personId: people.carla.id, trainingId },
      {
        ...given,
        kind: "training",
        personId: people.nina.id,
        startedOn: new Date("2026-04-08"),
        trainingId,
      },
    ]);

    await expect(publish(world, archive)).resolves.toMatchObject({ status: "invalid" });
    await expect(publish(world, archive, "maya")).resolves.toMatchObject({ status: "published" });
    await expect(readTraining(world)).resolves.toMatchObject({ isOpen: false, state: "retired" });

    await expect(
      client.query.teamsWorks.findMany({ columns: { personId: true }, where: { trainingId } }),
    ).resolves.toStrictEqual([{ personId: people.nina.id }]);

    await expect(
      client.$count(
        tables.teamsAssignments,
        matching.teamsAssignments({ stoppedAt: { isNull: true }, trainingId }),
      ),
    ).resolves.toBe(0);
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

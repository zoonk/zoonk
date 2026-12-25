import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { findRequirement } from "../../requirements/requirements";
import { ask, get } from "../_test-utils/ask-teams";
import { writeOurTrainings } from "../_test-utils/our-trainings";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { systemDb } from "../access/system-db";
import { getEdition } from "../trainings/get-edition";
import { reopenUntaughtPoints } from "../trainings/points/place-points";
import { settlePoints } from "../trainings/settle-points";
import { ZOONK_TEAMS_SLUG } from "../zoonk-company";
import { changeLawCourse } from "./change-law-course";
import { readRequired } from "./read-required";
import { setUpLaws } from "./set-up-laws";

const YORK = "us-harassment-new-york";
const WRITER = { model: "code", promptVersion: "test", runId: "test" };

async function findOurFirstLesson(): Promise<string> {
  const { id } = foundRow(
    await db.query.organizations.findFirst({ where: { slug: ZOONK_TEAMS_SLUG } }),
  );

  const edition = foundRow(
    await systemDb(db, id).query.teamsEditions.findFirst({
      where: { language: "en", training: { cardId: YORK } },
    }),
  );

  const lesson = foundRow(
    await db.query.lessons.findFirst({
      orderBy: { identityKey: "asc" },
      where: { homeChapter: { homeCourseId: edition.courseId } },
    }),
  );

  return lesson.id;
}

async function writeScreens(lessonId: string) {
  const picture = foundRow(
    await db
      .insert(tables.mediaAssets)
      .values({
        ...WRITER,
        kind: "image",
        reuseKey: randomUUID(),
        url: `https://files.example/${randomUUID()}.webp`,
        visibility: "private",
      })
      .returning(),
  );

  const screen = { ...WRITER, contractVersion: 1, kind: "explanation" as const, lessonId };
  await db.delete(tables.steps).where(eq(tables.steps.lessonId, lessonId));

  await db.insert(tables.steps).values([
    { ...screen, content: { text: "Old" }, position: 0, retiredAt: new Date(), version: 1 },
    {
      ...screen,
      content: { text: "Tell somebody you trust." },
      mediaAssetId: picture.id,
      position: 0,
      version: 2,
    },
  ]);

  return picture.id;
}

function openEdition({ organizationId }: TeamsWorld, trainingId: string) {
  return getEdition({ language: "en", organizationId, trainingId });
}

describe("a law’s course a company changes", () => {
  it("becomes theirs once, screens and pictures too, and ours stays ours", async () => {
    await writeOurTrainings(YORK);
    const ourLessonId = await findOurFirstLesson();
    const pictureId = await writeScreens(ourLessonId);
    const [world, other] = [await makeTeamsWorld(), await makeTeamsWorld()];

    const setUp = async (company: TeamsWorld) => {
      const sent = { cardIds: [YORK] };
      const { trainings } = await get(company, { capability: setUpLaws, sent });
      return trainings[0]?.id ?? "";
    };

    const [trainingId, otherId] = [await setUp(world), await setUp(other)];
    const ours = await openEdition(world, trainingId);

    const press = () => ask(world, { capability: changeLawCourse, sent: { trainingId } });
    const pressed = await Promise.all([press(), press()]);

    expect(pressed.map(({ status }) => status)).toStrictEqual(["ready", "ready"]);

    const theirs = await openEdition(world, trainingId);

    expect(theirs?.organizationId).toBe(world.organizationId);
    expect(theirs?.courseId).not.toBe(ours?.courseId);

    expect(theirs?.lessons.map(({ title }) => title)).toStrictEqual(
      ours?.lessons.map(({ title }) => title),
    );

    await expect(openEdition(other, otherId)).resolves.toMatchObject({ courseId: ours?.courseId });

    const copiedId = theirs?.lessons[0]?.id ?? "";
    const screens = await db.query.steps.findMany({ where: { lessonId: copiedId } });

    expect(screens).toMatchObject([
      { content: { text: "Tell somebody you trust." }, mediaAssetId: pictureId, retiredAt: null },
    ]);

    const required = await get(world, { capability: readRequired, sent: { trainingId } });

    expect(required).toMatchObject({ cardId: YORK, isOwnCourse: true, untaughtIds: [] });

    const points = await world.db.query.teamsPoints.findMany({ where: { trainingId } });

    const taught = (findRequirement(YORK)?.asks ?? []).filter(
      ({ by, id }) => by === "lesson" && required.askIds.includes(id),
    );

    expect(points.map(({ words }) => words).toSorted()).toStrictEqual(
      taught.map(({ words }) => words.en).toSorted(),
    );

    // Somebody changes that lesson, so what it taught is asked about again.
    await db.transaction((tx) =>
      reopenUntaughtPoints(tx, { lessonIds: [copiedId], organizationId: world.organizationId }),
    );

    const open = await world.db.query.teamsPoints.findMany({
      where: { state: "open", trainingId },
    });

    expect(open.length).toBeGreaterThan(0);
    expect(open.every(({ lessonId }) => lessonId === copiedId)).toBe(true);

    const sent = { as: "taught", pointIds: open.map(({ id }) => id), trainingId };
    await get(world, { capability: settlePoints, sent });

    await expect(
      get(world, { capability: readRequired, sent: { trainingId } }),
    ).resolves.toMatchObject({ untaughtIds: [] });
  });
});

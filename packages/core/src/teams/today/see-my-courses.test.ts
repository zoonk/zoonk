import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { beforeAll, describe, expect, it } from "vitest";
import { runResultSchema } from "../../practice/practice-run";
import { get } from "../_test-utils/ask-teams";
import { writtenCourse } from "../_test-utils/course-of";
import { writeOurTrainings } from "../_test-utils/our-trainings";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { seeCourse } from "../lessons/see-course";
import { pickLanguage } from "../people/pick-language";
import { seeMyCourses } from "./see-my-courses";
import { seeToday } from "./see-today";

const READY = new Date("2026-03-02");
const YORK = "us-harassment-new-york";

async function openOne(
  { db: client, organizationId }: TeamsWorld,
  { languages, title }: { languages: readonly string[]; title: string },
): Promise<string> {
  const training = foundRow(
    await client
      .insert(tables.teamsTrainings)
      .values({ isOpen: true, state: "ready", title })
      .returning(),
  );

  const written = await Promise.all(
    languages.map(async (language) => ({ language, ...(await writtenCourse(organizationId)) })),
  );

  if (written.length > 0) {
    await client
      .insert(tables.teamsEditions)
      .values(
        written.map(({ courseId, language }) => ({
          courseId,
          language,
          readyAt: READY,
          trainingId: training.id,
        })),
      );
  }

  return training.id;
}

async function giveNina({ db: client, people }: TeamsWorld, trainingId: string): Promise<void> {
  const { id: assignmentId } = foundRow(
    await client
      .insert(tables.teamsAssignments)
      .values({ givenById: people.maya.id, kind: "training", trainingId })
      .returning(),
  );

  await client
    .insert(tables.teamsWorks)
    .values({ assignmentId, kind: "training", personId: people.nina.id, trainingId });
}

type Practiced = { trainingId: string; workId: string };

async function practiceFirst(world: TeamsWorld, trainingId: string): Promise<Practiced> {
  const { db: client, people, practice } = world;
  const { situationId } = practice;
  const { userId } = people.nina;

  await client
    .update(tables.teamsTrainings)
    .set({ mark: 80, situationId })
    .where(eq(tables.teamsTrainings.id, trainingId));

  const work = foundRow(
    await client.query.teamsWorks.findFirst({ where: { personId: people.nina.id, trainingId } }),
  );

  const { lessons } = await get(world, {
    as: "nina",
    capability: seeCourse,
    sent: { givenId: work.id },
  });

  if (lessons.length > 0) {
    await client
      .insert(tables.teamsOwnParts)
      .values(
        lessons.map(({ id: lessonId, isCheck }, position) => ({
          isCheck,
          isOptional: !isCheck,
          language: "en",
          lessonId,
          lessonVersion: 1,
          position,
          trainingId,
          userId,
          workId: work.id,
        })),
      );
  }

  await client
    .update(tables.teamsWorks)
    .set({ practicedOn: READY })
    .where(eq(tables.teamsWorks.id, work.id));

  const [, missed] = lessons;

  await client
    .insert(tables.practiceRuns)
    .values({
      channel: "chat",
      endedAt: READY,
      ending: "theyLeft",
      mood: 1,
      page: {},
      result: runResultSchema.parse({
        counts: true,
        review: {
          knowsTheRest: true,
          lessons: missed
            ? [
                {
                  givenId: work.id,
                  lessonId: missed.id,
                  minutes: missed.minutes,
                  title: missed.title,
                },
              ]
            : [],
          moment: 1,
          note: null,
          title: "Diane left",
          tryThis: "Ask what would work.",
        },
      }),
      situationId,
      userId,
      workId: work.id,
    });

  return { trainingId, workId: work.id };
}

function setKnown({ db: client }: TeamsWorld, { workId }: Practiced, isOptional: boolean) {
  return client
    .update(tables.teamsOwnParts)
    .set({ isOptional })
    .where(matching.teamsOwnParts({ isCheck: false, workId }));
}

async function countBoth(world: TeamsWorld): Promise<{ courses: number; today: number }> {
  const courses = await countDatabaseStatements(() =>
    get(world, { as: "nina", capability: seeMyCourses }),
  );

  const today = await countDatabaseStatements(() =>
    get(world, { as: "nina", capability: seeToday }),
  );

  return { courses: courses.statements, today: today.statements };
}

describe("the courses on somebody's list", () => {
  let world: TeamsWorld;

  beforeAll(async () => {
    world = await makeTeamsWorld();
    await writeOurTrainings(YORK);

    await Promise.all([
      openOne(world, { languages: ["en", "es"], title: "Closing the shop" }),
      openOne(world, { languages: [], title: "Not written yet" }),

      world.db
        .insert(tables.teamsTrainings)
        .values({ cardId: YORK, isOpen: true, state: "ready", title: "Harassment at work" }),

      openOne(world, { languages: ["en"], title: "Given alone" }).then((id) => giveNina(world, id)),
    ]);
  });

  it("has a law's course from ours, and leaves out one nobody can open", async () => {
    const { given, open } = await get(world, { as: "nina", capability: seeMyCourses });

    expect({
      given: given.map(({ title }) => title),
      open: open.map(({ title }) => title),
    }).toStrictEqual({
      given: ["Refunds after 30 days", "Given alone"],
      open: ["Closing the shop", "Harassment at work"],
    });

    expect(open.every(({ lessons, minutes }) => lessons > 0 && minutes > 0)).toBe(true);
  });

  it("asks the database as often for many courses as for a few", async () => {
    const few = await countBoth(world);

    const more = await Promise.all(
      Array.from({ length: 6 }, (_, index) =>
        openOne(world, { languages: ["en", "es"], title: `Course ${index}` }),
      ),
    );

    await Promise.all(more.slice(0, 3).map((id) => giveNina(world, id)));

    await expect(countBoth(world)).resolves.toStrictEqual(few);
  });

  it("counts the same lessons as left everywhere after a practice, and reads every practice at once", async () => {
    const opened = async (title: string) => {
      const trainingId = await openOne(world, { languages: ["en"], title });
      await giveNina(world, trainingId);
      return practiceFirst(world, trainingId);
    };

    const first = await opened("An angry customer");

    const [courses, today, course] = await Promise.all([
      get(world, { as: "nina", capability: seeMyCourses }),
      get(world, { as: "nina", capability: seeToday }),
      get(world, { as: "nina", capability: seeCourse, sent: { givenId: first.workId } }),
    ]);

    const left = course.lessons.filter(({ isDone, isKnown }) => !isDone && !isKnown);
    const onToday = today.open.find(({ id }) => id === first.workId);

    expect(left.map(({ id }) => id)).toStrictEqual(course.lessons.slice(1).map(({ id }) => id));
    expect(courses.given.find(({ givenId }) => givenId === first.workId)?.lessons).toBe(2);
    expect(onToday).toMatchObject({ lessons: { done: 1, total: 3 }, nextLessonId: left[0]?.id });

    // Knowing it costs one statement more, however many courses she practiced.
    await setKnown(world, first, false);
    const without = await countBoth(world);
    await setKnown(world, first, true);
    const few = await countBoth(world);

    expect(few).toStrictEqual({ courses: without.courses + 1, today: without.today + 1 });

    await Promise.all(
      ["A late delivery", "No to a discount", "A wrong order"].map((title) => opened(title)),
    );

    await expect(countBoth(world)).resolves.toStrictEqual(few);
  });

  it("calls a course what it's called in the language somebody picked, for them alone", async () => {
    const { db: client } = world;
    const trainingId = await openOne(world, { languages: ["en", "es"], title: "Opening the shop" });

    const { courseId } = foundRow(
      await client.query.teamsEditions.findFirst({ where: { language: "es", trainingId } }),
    );

    await db
      .update(tables.courses)
      .set({ title: "Abrir la tienda" })
      .where(eq(tables.courses.id, courseId));

    await get(world, { as: "priya", capability: pickLanguage, sent: { language: "es" } });

    const titleFor = async (as: "noah" | "priya") => {
      const { open } = await get(world, { as, capability: seeMyCourses, sent: {} });
      return open.find(({ givenId }) => givenId === trainingId)?.title;
    };

    await expect(titleFor("priya")).resolves.toBe("Abrir la tienda");
    await expect(titleFor("noah")).resolves.toBe("Opening the shop");
  });
});

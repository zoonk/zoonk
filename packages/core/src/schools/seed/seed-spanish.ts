import "server-only";
import { db, foundRow, tables } from "@zoonk/db";
import { addIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { normalizeString } from "@zoonk/utils/string";
import { workInSchool } from "../access/work-in-school";
import { toCourseSubject } from "../classes/class-shape";
import { getWeekStart } from "../goal/goal-rules";
import { seededClassId, seededId, seededPersonId, seededSubjectId } from "./seeded-ids";
import { type SeededSchool } from "./write-school";

const lessons = [
  {
    title: "A new classmate",
    words: [
      ["hola", "hello"],
      ["adiós", "goodbye"],
      ["gracias", "thanks"],
    ],
  },
  {
    title: "In my bag",
    words: [
      ["el lápiz", "the pencil"],
      ["el libro", "the book"],
      ["el papel", "the paper"],
    ],
  },
  {
    title: "At lunch",
    words: [
      ["el pan", "the bread"],
      ["la leche", "the milk"],
      ["el agua", "the water"],
    ],
  },
  {
    title: "After school",
    words: [
      ["el parque", "the park"],
      ["la bici", "the bike"],
      ["la pelota", "the ball"],
    ],
  },
] as const;

const name = "Spanish 1";
const courseId = seededId(name, "course");
const subjectKey = toCourseSubject(courseId);

const chapters = lessons.map(({ title, words }, position) => ({
  chapterId: seededId(name, title, "chapter"),
  lessonId: seededId(name, title, "lesson"),
  position,
  title,
  words,
}));

async function seedLessons() {
  const { id: organizationId } = foundRow(
    await db.query.organizations.findFirst({ where: { slug: AI_ORG_SLUG } }),
  );

  const written = {
    generatedAt: new Date(),
    model: "school-sample",
    promptVersion: "1",
    runId: courseId,
  };

  const course = { ...written, language: "en", stage: "youngTeens" as const, targetLanguage: "es" };

  await db
    .insert(tables.courses)
    .values({
      ...course,
      format: "language",
      id: courseId,
      isPublished: false,
      normalizedTitle: "spanish 1",
      organizationId,
      outlineStatus: "completed",
      slug: "spanish-1",
      title: name,
    })
    .onConflictDoNothing();

  await db
    .insert(tables.chapters)
    .values(
      chapters.map(({ chapterId, position, title }) => ({
        description: title,
        homeCourseId: courseId,
        id: chapterId,
        identityKey: chapterId,
        language: "en",
        level: "beginner" as const,
        normalizedTitle: normalizeString(title),
        outlineStatus: "completed" as const,
        slug: `spanish-1-${position}`,
        title,
        ...written,
      })),
    )
    .onConflictDoNothing();

  await db
    .insert(tables.courseChapters)
    .values(
      chapters.map(({ chapterId, position }) => ({
        chapterId,
        courseId,
        level: "beginner" as const,
        position,
      })),
    )
    .onConflictDoNothing();

  await db
    .insert(tables.lessons)
    .values(
      chapters.map(({ chapterId, lessonId, position, title }) => ({
        ...course,
        contentStatus: "completed" as const,
        description: title,
        estimatedMinutes: 3,
        homeChapterId: chapterId,
        id: lessonId,
        identityKey: lessonId,
        level: "beginner" as const,
        normalizedTitle: normalizeString(title),
        slug: `spanish-1-${position}`,
        specStatus: "completed" as const,
        title,
      })),
    )
    .onConflictDoNothing();

  await db
    .insert(tables.chapterLessons)
    .values(chapters.map(({ chapterId, lessonId }) => ({ chapterId, lessonId, position: 0 })))
    .onConflictDoNothing();

  const cards = chapters.flatMap(({ lessonId, words }) =>
    words.map(([word, translation], position) => ({ lessonId, position, translation, word })),
  );

  await db
    .insert(tables.words)
    .values(
      cards.map(({ word }) => ({
        ...written,
        id: seededId(name, word),
        organizationId,
        targetLanguage: "es",
        word,
      })),
    )
    .onConflictDoNothing();

  const saved = await db.query.words.findMany({
    columns: { id: true, word: true },
    where: {
      organizationId,
      readingKey: "",
      targetLanguage: "es",
      word: { in: cards.map(({ word }) => word) },
    },
  });

  const rows = cards.map(({ lessonId, word, position, translation }) => ({
    ...written,
    lessonId,
    position,
    translation,
    wordId: foundRow(saved.find((one) => one.word === word)).id,
  }));

  await db.insert(tables.lessonWords).values(rows).onConflictDoNothing();

  await db
    .insert(tables.steps)
    .values(
      rows.map(({ lessonId, wordId, position }) => ({
        ...written,
        content: {},
        contractVersion: 1,
        id: seededId(name, lessonId, wordId),
        kind: "vocabulary" as const,
        lessonId,
        position,
        wordId,
      })),
    )
    .onConflictDoNothing();
}

export async function seedSpanish({
  classes,
  key,
  timeZone,
}: Pick<SeededSchool, "classes" | "key" | "timeZone">) {
  await seedLessons();
  const classId = seededClassId(key, name);
  const classSubjectId = seededSubjectId(key, { name, subject: subjectKey });
  const teacher = seededPersonId(key, ["Grace", "Lin"]);

  const from = getWeekStart({
    day: getIsoDay({ now: new Date(), timeZone }),
    week: [1, 2, 3, 4, 5],
  });

  const students = (classes.find((one) => one.name === "6A")?.students ?? []).map((who, index) => ({
    enrollmentId: seededId(key, name, ...who),
    index,
    personId: seededPersonId(key, who),
  }));

  const first = foundRow(chapters.at(0));
  const assignmentId = seededId(key, name, "give");

  await workInSchool(seededId(key, "school"), async ({ db: client }) => {
    await client
      .insert(tables.schoolClasses)
      .values({ gradeKeys: ["6"], id: classId, name, yearId: seededId(key, "year") })
      .onConflictDoNothing();

    await client
      .insert(tables.schoolRoles)
      .values({
        classId,
        id: seededId(key, name, "teacher"),
        personId: teacher,
        reach: "schoolClass",
        role: "teacher",
        startsAt: new Date("2020-01-01"),
      })
      .onConflictDoNothing();

    await client
      .insert(tables.classSubjects)
      .values({
        classId,
        grades: [
          {
            course: courseId,
            grade: "6",
            language: { check: false, from: "en", stage: "youngTeens", to: "es" },
          },
        ],
        id: classSubjectId,
        subjectKey,
        weekly: [{ enrollmentIds: [], from: addIsoDays({ day: from, days: -28 }), minutes: 20 }],
      })
      .onConflictDoNothing();

    await client
      .insert(tables.enrollments)
      .values(
        students.map(({ enrollmentId, personId, index }) => ({
          classId,
          gradeKey: "6",
          id: enrollmentId,
          kind: "extra" as const,
          number: index + 1,
          personId,
          startsOn: new Date(addIsoDays({ day: from, days: -35 })),
        })),
      )
      .onConflictDoNothing();

    await client
      .insert(tables.studentCourses)
      .values(
        students
          .filter(({ index }) => index > 0)
          .map(({ index, personId }) => ({
            chapterId: chapters[index % chapters.length]?.chapterId,
            courseId,
            personId,
          })),
      )
      .onConflictDoNothing();

    await client
      .insert(tables.assignments)
      .values({
        classId,
        classSubjectId,
        content: { questions: [] },
        id: assignmentId,
        kind: "lesson",
        lessonId: first.lessonId,
        lessonVersion: 1,
      })
      .onConflictDoNothing();

    const works = students.flatMap(({ enrollmentId, personId, index }) =>
      [0, 1, 2, 3].flatMap((week) => {
        if (index === 0) {
          return [];
        }

        const minutes = (index + week) % 4 === 0 ? index % 18 : 20 + (index % 9);
        const finishedAt = new Date(`${addIsoDays({ day: from, days: -7 * week })}T16:00:00Z`);

        return minutes === 0
          ? []
          : [
              {
                assignmentId,
                classId,
                enrollmentId,
                finishedAt,
                personId,
                seconds: minutes * 60,
                startedAt: new Date(finishedAt.getTime() - minutes * 60_000),
                state: "finished" as const,
                try: 4 - week,
              },
            ];
      }),
    );

    await client.insert(tables.works).values(works).onConflictDoNothing();
  });
}

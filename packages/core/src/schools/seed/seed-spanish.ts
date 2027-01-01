import "server-only";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { StepKind, db, foundRow, tables } from "@zoonk/db";
import { addIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { normalizeString } from "@zoonk/utils/string";
import { z } from "zod";
import { STEP_CONTRACT_VERSION } from "../../library/steps/contract/step-contract";
import { workInSchool } from "../access/work-in-school";
import { toCourseSubject } from "../classes/class-shape";
import { getWeekStart } from "../goal/goal-rules";
import { seededClassId, seededId, seededPersonId, seededSubjectId } from "./seeded-ids";
import { type SeededSchool } from "./write-school";

const FILE = resolve(import.meta.dirname, "../../../fixtures/school-languages/en-es.json");
/** In the schools app's public folder. */
const MEDIA = "/made-up/spoken/";

const soundSchema = z.object({ durationMs: z.int(), file: z.string(), model: z.string() });

const sentenceSchema = z.object({
  distractors: z.array(z.string()),
  explanation: z.string(),
  sentence: z.string(),
  sound: soundSchema,
  translation: z.string(),
  translationDistractors: z.array(z.string()),
});

const wordSchema = z.object({
  distractors: z.array(z.string()),
  note: z.string().nullable(),
  pronunciation: z.string(),
  sound: soundSchema.nullable(),
  tip: z.string().nullable(),
  translation: z.string(),
  use: z.string().nullable(),
  word: z.string(),
});

const stepSchema = z.object({
  content: z.looseObject({}),
  kind: z.enum(StepKind),
  sentence: z.string().nullable(),
  word: z.string().nullable(),
});

const writtenSchema = z.object({
  description: z.string(),
  model: z.string(),
  promptVersion: z.string(),
  sentences: z.array(sentenceSchema),
  steps: z.array(stepSchema),
  /** The words of its tiles that aren't among its own. */
  tiles: z.array(wordSchema.pick({ sound: true, word: true })),
  words: z.array(wordSchema),
});

const plannedSchema = z.object({
  canDo: z.string(),
  description: z.string(),
  minutes: z.int(),
  picture: z.string().optional(),
  title: z.string(),
});

const topicSchema = z.object({
  description: z.string(),
  lessons: z.array(plannedSchema),
  title: z.string(),
});

/** What the writer and the voice made once for this pair of languages, kept as it came out. */
const courseSchema = z.object({
  /** The first topic's first three. */
  lessons: z.array(writtenSchema),
  topics: z.array(topicSchema),
});

type Course = z.output<typeof courseSchema>;
type Lesson = z.output<typeof writtenSchema>;

const name = "Spanish 1";
const courseId = seededId(name, "course");
const subjectKey = toCourseSubject(courseId);

/** So a student placed in one of the next topics has something to open there: three cards, with no sound. */
const STARTERS = [
  [
    ["el agua", "the water"],
    ["la leche", "the milk"],
    ["el jugo", "the juice"],
  ],
  [
    ["el baño", "the restroom"],
    ["la puerta", "the door"],
    ["la escuela", "the school"],
  ],
  [
    ["el lápiz", "the pencil"],
    ["el libro", "the book"],
    ["el papel", "the paper"],
  ],
] as const;

/** As many topics as the class is spread over. */
const REACHED = STARTERS.length + 1;

function toStarter(words: (typeof STARTERS)[number]): Lesson {
  return {
    description: words.map(([, translation]) => translation).join(", "),
    model: "school-sample",
    promptVersion: "1",
    sentences: [],
    steps: words.map(([word]) => ({ content: {}, kind: "vocabulary", sentence: null, word })),
    tiles: [],
    words: words.map(([word, translation]) => ({
      distractors: [],
      note: null,
      pronunciation: "",
      sound: null,
      tip: null,
      translation,
      use: null,
      word,
    })),
  };
}

function placeTopics({ lessons: real, topics }: Course) {
  return topics.map((topic, at) => ({
    ...topic,
    chapterId: seededId(name, topic.title, "chapter"),
    lessons: topic.lessons.map((lesson, position) => {
      const starter = at > 0 && position === 0 ? STARTERS[at - 1] : undefined;

      return {
        ...lesson,
        lessonId: seededId(name, topic.title, lesson.title, "lesson"),
        position,
        written: (at === 0 && real[position]) || (starter && toStarter(starter)) || null,
      };
    }),
    position: at,
  }));
}

type Topic = ReturnType<typeof placeTopics>[number];

const toAudio = (sound: z.output<typeof soundSchema> | null) =>
  sound ? { audioModel: sound.model, audioUrl: `${MEDIA}${sound.file}` } : {};

async function saveOutline({
  organizationId,
  topics,
}: {
  organizationId: string;
  topics: readonly Topic[];
}) {
  const written = {
    generatedAt: new Date(),
    model: "school-sample",
    promptVersion: "1",
    runId: courseId,
  };

  const course = { ...written, language: "en", stage: "youngTeens" as const, targetLanguage: "es" };
  const level = "beginner" as const;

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
      topics.map(({ chapterId, description, position, title }) => ({
        ...written,
        description,
        homeCourseId: courseId,
        id: chapterId,
        identityKey: chapterId,
        language: "en",
        level,
        normalizedTitle: normalizeString(title),
        outlineStatus: "completed" as const,
        slug: `spanish-1-${position}`,
        title,
      })),
    )
    .onConflictDoNothing();

  await db
    .insert(tables.courseChapters)
    .values(topics.map(({ chapterId, position }) => ({ chapterId, courseId, level, position })))
    .onConflictDoNothing();

  const placed = topics.flatMap(({ chapterId, lessons, position: at }) =>
    lessons.map((lesson) => ({ ...lesson, at, chapterId })),
  );

  await db
    .insert(tables.lessons)
    .values(
      placed.map(({ at, canDo, chapterId, lessonId, position, title, ...lesson }) => ({
        ...course,
        canDo,
        contentStatus: lesson.written ? ("completed" as const) : ("pending" as const),
        description: lesson.written?.description ?? lesson.description,
        estimatedMinutes: lesson.minutes,
        homeChapterId: chapterId,
        id: lessonId,
        identityKey: lessonId,
        level,
        normalizedTitle: normalizeString(title),
        slug: `spanish-1-${at}-${position}`,
        specStatus: "completed" as const,
        summary: lesson.written && {
          ideas: lesson.written.words.map(({ translation, use, word }) => ({
            label: word,
            text: use ?? translation,
          })),
        },
        title,
      })),
    )
    .onConflictDoNothing();

  await db
    .insert(tables.chapterLessons)
    .values(placed.map(({ chapterId, lessonId, position }) => ({ chapterId, lessonId, position })))
    .onConflictDoNothing();
}

/** Its words and lines are everyone's, so one another sample saved first keeps its row. */
async function saveVocabulary({
  lessons,
  organizationId,
}: {
  lessons: readonly Lesson[];
  organizationId: string;
}) {
  const shared = { organizationId, targetLanguage: "es" };

  const words = new Map(
    lessons.flatMap((lesson) =>
      [...lesson.tiles, ...lesson.words].map(({ sound, word }) => [word, toAudio(sound)] as const),
    ),
  );

  const sentences = new Map(
    lessons.flatMap((lesson) =>
      lesson.sentences.map(({ sentence, sound }) => [sentence, toAudio(sound)] as const),
    ),
  );

  await db
    .insert(tables.words)
    .values([...words].map(([word, audio]) => ({ ...shared, ...audio, word })))
    .onConflictDoNothing();

  await db
    .insert(tables.sentences)
    .values([...sentences].map(([sentence, audio]) => ({ ...shared, ...audio, sentence })))
    .onConflictDoNothing();

  const [savedWords, savedSentences] = await Promise.all([
    db.query.words.findMany({
      columns: { id: true, word: true },
      where: { ...shared, readingKey: "", word: { in: [...words.keys()] } },
    }),
    db.query.sentences.findMany({
      columns: { id: true, sentence: true },
      where: { ...shared, sentence: { in: [...sentences.keys()] } },
    }),
  ]);

  return {
    sentenceIds: new Map(savedSentences.map(({ id, sentence }) => [sentence, id])),
    wordIds: new Map(savedWords.map(({ id, word }) => [word, id])),
  };
}

async function saveLesson({
  lesson: { model, promptVersion, sentences, steps, words },
  lessonId,
  sentenceIds,
  wordIds,
}: Awaited<ReturnType<typeof saveVocabulary>> & { lesson: Lesson; lessonId: string }) {
  const written = { generatedAt: new Date(), lessonId, model, promptVersion, runId: courseId };

  await db
    .insert(tables.lessonWords)
    .values(
      words.map(({ distractors, note, pronunciation, tip, translation, word }, position) => ({
        ...written,
        distractors,
        note,
        position,
        pronunciation: pronunciation || null,
        pronunciationTip: tip,
        translation,
        wordId: foundRow(wordIds.get(word)),
      })),
    )
    .onConflictDoNothing();

  if (sentences.length > 0) {
    await db
      .insert(tables.lessonSentences)
      .values(
        sentences.map(({ sentence, sound: _sound, ...line }, position) => ({
          ...written,
          ...line,
          ordersOwedAt: null,
          position,
          sentenceId: foundRow(sentenceIds.get(sentence)),
        })),
      )
      .onConflictDoNothing();
  }

  await db
    .insert(tables.steps)
    .values(
      steps.map(({ content, kind, sentence, word }, position) => ({
        ...written,
        content,
        contractVersion: STEP_CONTRACT_VERSION,
        id: seededId(name, lessonId, String(position)),
        kind,
        position,
        sentenceId: sentence && foundRow(sentenceIds.get(sentence)),
        wordId: word && foundRow(wordIds.get(word)),
      })),
    )
    .onConflictDoNothing();
}

async function seedCourse(): Promise<Topic[]> {
  const topics = placeTopics(courseSchema.parse(JSON.parse(await readFile(FILE, "utf8"))));

  const { id: organizationId } = foundRow(
    await db.query.organizations.findFirst({ where: { slug: AI_ORG_SLUG } }),
  );

  await saveOutline({ organizationId, topics });

  const written = topics.flatMap(({ lessons }) =>
    lessons.flatMap(({ lessonId, written: lesson }) => (lesson ? [{ lesson, lessonId }] : [])),
  );

  const ids = await saveVocabulary({
    lessons: written.map(({ lesson }) => lesson),
    organizationId,
  });

  await Promise.all(written.map((one) => saveLesson({ ...ids, ...one })));
  return topics;
}

/** A class of Spanish with the whole course it would have, four weeks in. Answers with its lessons' pictures. */
export async function seedSpanish({
  classes,
  key,
  timeZone,
}: Pick<SeededSchool, "classes" | "key" | "timeZone">): Promise<
  { lessonId: string; picture: string }[]
> {
  const topics = await seedCourse();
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

  const first = foundRow(topics[0]?.lessons[0]);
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
            chapterId: topics[index % REACHED]?.chapterId,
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

  return topics.flatMap(({ lessons }) =>
    lessons.flatMap(({ lessonId, picture }) => (picture ? [{ lessonId, picture }] : [])),
  );
}

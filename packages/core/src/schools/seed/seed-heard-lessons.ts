import "server-only";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { countedThingsSchema } from "@zoonk/ai/tasks/images/counted-things";
import { type HeardScreen } from "@zoonk/ai/tasks/schools/heard-lesson-schema";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { z } from "zod";
import { getSpeechClipKey } from "../../audio/speech-clip-key";
import { LIBRARY_OWNER } from "../../library/_utils/content-organization";
import { HEARD_STAGE, linkHeardPictures } from "../../library/items/heard-lesson";
import { questionItemData } from "../../library/lessons/_utils/screen-question-item";
import { toHeardContent } from "../../library/lessons/heard/heard-lesson";
import { toCheckQuestion } from "../../library/steps/_utils/check-question";
import { STEP_CONTRACT_VERSION } from "../../library/steps/contract/step-contract";
import { readSharedLibrary } from "../access/shared-library";
import { storeSchoolUnit } from "../library/store-unit";
import { giveSeedLesson } from "./seed-class-lesson";
import { seedScreenTest } from "./seed-class-test";
import { seedPractice } from "./seed-class-work";
import { placeCourse, writeSeedLessons } from "./seed-units";
import { seededId } from "./seeded-ids";
import { type SeededAdult, type SeededSchool } from "./write-school";

const FOLDER = resolve(import.meta.dirname, "../../../fixtures/heard-lessons");
/** In the schools app's public folder. */
const MEDIA = "/made-up/heard/";
const MINUTES = 3;
const GRADE = "1";

const pictureSchema = z.object({
  alt: z.string(),
  counted: countedThingsSchema.nullable(),
  file: z.string(),
  prompt: z.string(),
});

const about = {
  parts: z.array(z.int()),
  says: z.string(),
  skill: z.int(),
  words: z.string().nullable(),
};

const optionSchema = z.object({
  feedback: z.string(),
  isRight: z.boolean(),
  picture: pictureSchema,
  says: z.string(),
});

/** What the writer, the illustrator and the voice made once, kept as it came out. */
const lessonSchema = z.object({
  /** The words of an official item it answers, when its class's curriculum has one. */
  asks: z.string().nullable(),
  canDo: z.string(),
  code: z.string().nullable(),
  description: z.string(),
  language: z.string(),
  model: z.string(),
  promptVersion: z.string(),
  runId: z.string(),
  screens: z.array(
    z.discriminatedUnion("kind", [
      z.object({ ...about, kind: z.literal("see"), picture: pictureSchema }),
      z.object({
        ...about,
        kind: z.literal("pick"),
        options: z.array(optionSchema),
        picture: pictureSchema.nullable(),
        standsAlone: z.boolean(),
      }),
    ]),
  ),
  skill: z.string(),
  title: z.string(),
  voice: z.array(
    z.object({ durationMs: z.int(), file: z.string(), model: z.string(), text: z.string() }),
  ),
});

type Lesson = z.output<typeof lessonSchema>;
type Picture = z.output<typeof pictureSchema>;

const LICENSE = { promptVersion: "seed", runId: "seed" };
const toAssetId = (file: string) => seededId("heard-lesson", file);

function listPictures({ screens }: Lesson): Picture[] {
  return screens.flatMap(({ picture, ...screen }) => [
    ...(picture ? [picture] : []),
    ...("options" in screen ? screen.options.map((option) => option.picture) : []),
  ]);
}

async function writeMedia(lesson: Lesson): Promise<void> {
  const { language, voice } = lesson;
  const generatedAt = new Date();

  await db
    .insert(tables.mediaAssets)
    .values([
      ...listPictures(lesson).map(({ alt, file, prompt }) => ({
        ...LICENSE,
        alt,
        generatedAt,
        id: toAssetId(file),
        kind: "image" as const,
        mimeType: "image/webp",
        model: lesson.model,
        prompt,
        reuseKey: `seed:${file}`,
        url: `${MEDIA}${file}`,
      })),
      ...voice.map(({ durationMs, file, model, text }) => ({
        ...LICENSE,
        durationMs,
        generatedAt,
        id: toAssetId(file),
        kind: "audio" as const,
        language,
        mimeType: "audio/mpeg",
        model,
        prompt: text,
        reuseKey: getSpeechClipKey({ language, text }),
        url: `${MEDIA}${file}`,
      })),
    ])
    .onConflictDoNothing();
}

/** Which picture each answer is. The player's order of them is the content's own. */
function linkOptions({
  content,
  screen,
  stepId,
}: {
  content: ReturnType<typeof toHeardContent>;
  screen: Lesson["screens"][number];
  stepId: string;
}) {
  return screen.kind === "pick" && "options" in content
    ? content.options.flatMap(({ id, text }) => {
        const picture = screen.options.find(({ says }) => says === text)?.picture;
        return picture ? [{ mediaAssetId: toAssetId(picture.file), optionId: id, stepId }] : [];
      })
    : [];
}

/** Each screen that asks is a question of the bank, as when a lesson is saved and drawn. */
async function bankScreens({
  contents,
  lesson: { language, model, promptVersion, runId, screens },
  lessonId,
  skillId,
  toStepId,
}: {
  contents: readonly ReturnType<typeof toHeardContent>[];
  lesson: Lesson;
  lessonId: string;
  skillId: string;
  toStepId: (index: number) => string;
}): Promise<string[]> {
  const rows = screens.flatMap((screen, index) => {
    const question =
      screen.kind === "pick" && screen.standsAlone ? toCheckQuestion(contents[index]) : null;

    return question
      ? [{ id: seededId(lessonId, "question", String(index)), question, stepId: toStepId(index) }]
      : [];
  });

  await db
    .insert(tables.items)
    .values(
      rows.map(({ id, question }) => ({
        ...questionItemData({
          contentOwner: LIBRARY_OWNER,
          language,
          question,
          skillId,
          stage: HEARD_STAGE,
        }),
        generatedAt: new Date(),
        id,
        model,
        promptVersion,
        runId,
      })),
    )
    .onConflictDoNothing();

  await Promise.all(
    rows.map(({ id, stepId }) =>
      db.update(tables.steps).set({ itemId: id }).where(eq(tables.steps.id, stepId)),
    ),
  );

  await linkHeardPictures(lessonId);
  return rows.map(({ id }) => id);
}

async function writeHeardLesson({
  course,
  lesson,
}: {
  course: string;
  lesson: Lesson;
}): Promise<{ courseId: string; itemIds: string[]; lessonId: string; skillId: string }> {
  const { canDo, description, language, model, promptVersion, runId, screens, skill, title } =
    lesson;

  const contents = screens.map((screen) => toHeardContent(screen satisfies HeardScreen));

  const written = await writeSeedLessons({
    course: { language, title: course },
    file: `heard-${language}`,
    stage: "firstReaders",
    unit: {
      itemSkills: [],
      lessons: [
        {
          canDo,
          description,
          minutes: MINUTES,
          proofs: [],
          skills: [0],
          status: "ready",
          steps: screens.map(({ kind }, index) => ({
            content: { ...contents[index] },
            contractVersion: STEP_CONTRACT_VERSION,
            kind: kind === "see" ? "explanation" : "check",
            marks: null,
          })),
          title,
        },
      ],
      plans: [],
      skills: [skill],
      unit: { description, model, promptVersion, runId, title },
    },
  });

  await writeMedia(lesson);
  const skillId = written.skillId(0);

  await Promise.all(
    screens.map(({ picture }, index) =>
      db
        .update(tables.steps)
        .set({ mediaAssetId: picture && toAssetId(picture.file), skillId })
        .where(eq(tables.steps.id, written.stepId(0, index))),
    ),
  );

  const links = screens.flatMap((screen, index) => {
    const content = contents[index];
    return content ? linkOptions({ content, screen, stepId: written.stepId(0, index) }) : [];
  });

  await db.insert(tables.stepOptionPictures).values(links).onConflictDoNothing();
  const lessonId = written.lessonId(0);

  const itemIds = await bankScreens({
    contents,
    lesson,
    lessonId,
    skillId,
    toStepId: (index) => written.stepId(0, index),
  });

  return { courseId: written.courseId, itemIds, lessonId, skillId };
}

async function findItemId({ code, curriculum }: { code: string; curriculum: string }) {
  const { id } = await readSharedLibrary((client) =>
    client.query.curriculumItems
      .findFirst({
        columns: { id: true },
        where: {
          code,
          framework: { publisherId: curriculum },
          gradeKeys: { arrayContains: [GRADE] },
        },
      })
      .then(foundRow),
  );

  return id;
}

type HeardClass = {
  className: string;
  course: string;
  curriculum?: string;
  file: string;
  picture: string;
  school: SeededSchool;
  subject: string;
  teacher: SeededAdult["name"];
  /** A test open this week on its questions, which half of the class practiced already. */
  test?: string;
};

/** A class of 6 and 7 whose teacher gave it a lesson it hears, in three languages and three subjects. */
export async function seedHeardLessons(
  classes: readonly HeardClass[],
): Promise<{ lessonId: string; picture: string }[]> {
  const pictured: { lessonId: string; picture: string }[] = [];

  for (const {
    className,
    course,
    curriculum,
    file,
    picture,
    school,
    subject,
    teacher,
    test,
  } of classes) {
    // oxlint-disable-next-line no-await-in-loop -- A database has few connections, and the rest of the seed waits for them.
    const lesson = await readFile(resolve(FOLDER, `${file}.json`), "utf8").then((text) =>
      lessonSchema.parse(JSON.parse(text)),
    );

    // oxlint-disable-next-line no-await-in-loop -- See above.
    const { courseId, itemIds, lessonId, skillId } = await writeHeardLesson({ course, lesson });
    const { asks, code, model, promptVersion, runId } = lesson;
    pictured.push({ lessonId, picture });

    if (curriculum && asks && code) {
      const place = { curriculum, gradeKey: GRADE, subjectKey: subject };
      // oxlint-disable-next-line no-await-in-loop -- See above.
      await placeCourse({ ...place, courseId });

      // oxlint-disable-next-line no-await-in-loop -- See above.
      await storeSchoolUnit({
        itemSkills: [{ code, skillIds: [skillId] }],
        // oxlint-disable-next-line no-await-in-loop -- See above.
        items: { ids: { [code]: await findItemId({ code, curriculum }) } },
        lessons: [
          { lessonId, proofs: [{ asks, code, isTaught: true, lessonId, model }], status: "ready" },
        ],
        plans: [],
        unit: { model, promptVersion, runId },
      });
    }

    // oxlint-disable-next-line no-await-in-loop -- See above.
    await giveSeedLesson({
      className,
      ...(!curriculum && { courseId }),
      grade: GRADE,
      lessonId,
      name: `heard lesson ${className}`,
      school,
      subject,
      teacher,
    });

    if (test) {
      const asked = { className, itemIds, school, subject, teacher };
      // oxlint-disable-next-line no-await-in-loop -- See above.
      await seedPractice({ ...asked, daysAgo: 1, doneBy: 1 / 2, skillName: lesson.skill });
      // oxlint-disable-next-line no-await-in-loop -- See above.
      await seedScreenTest({ ...asked, title: test });
    }
  }

  return pictured;
}

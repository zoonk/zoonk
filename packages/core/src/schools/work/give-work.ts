import "server-only";
import { randomUUID, randomUUIDv7 } from "node:crypto";
import { WRITING_KINDS } from "@zoonk/ai/tasks/schools/writing-task-schema";
import { eq, foundRow, sql, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { readPracticeSkill } from "../../library/items/practice-bank";
import { readCurrentLessonVersion } from "../../library/lessons/lesson-versions";
import { isSharedLesson } from "../../library/lessons/read-lesson-stage";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { isToolForGrades } from "../ai/may-use-ai";
import { oweNextUnit } from "../content/owe-content";
import { startWritingLessons } from "../due/start-due-work";
import { mayUseLesson } from "../library/own-lessons";
import { dropWorkColumns, readWorkColumns } from "../marks/work-columns";
import { readReadingText } from "../reading/reading-texts";
import { keepReadyKey, listReadyPoints } from "../writing/ready-points";
import { MOST_POINTS, rubricPointSchema } from "../writing/rubric-point";
import { type GivenText, MOST_TEXTS, givenTextSchema } from "../writing/text-to-read-first";
import { FIRST_VERSION, assignmentContentSchemas } from "./assignment-content";
import { toDueAt } from "./due-days";
import { FILE_ANSWERS, MAX_PROMPT } from "./file-answers";
import { pinLesson } from "./give-lesson";
import { toLessonContent } from "./given-lesson";
import { pickReceivers, readClassToGive } from "./given-to";
import { loadToPlay } from "./load-to-play";
import { makeVersion } from "./make-version";
import { isOldEnough } from "./old-enough";
import { copyBankQuestions } from "./practice-questions";
import { readAssignment } from "./read-assignment";
import { toJson } from "./to-json";
import { WHOLE_CLASS_RULES } from "./whole-class";

const MAX_TITLE = 120;
const MOST_QUESTIONS = 20;

const written = {
  prompt: z.string().trim().max(MAX_PROMPT),
  title: z.string().trim().min(1).max(MAX_TITLE),
};

/** What they read before they start. */
const textsFirstSchema = z.array(givenTextSchema).max(MOST_TEXTS).default([]);

const givenWorkSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("lesson"), lessonId: uuidSchema() }),
  z.strictObject({
    /** The very questions the teacher was shown. */
    itemIds: z.array(uuidSchema()).min(1).max(MOST_QUESTIONS),
    kind: z.literal("practice"),
    skillId: uuidSchema(),
  }),
  z.strictObject({
    ...written,
    kind: z.literal("writing"),
    /** What the teacher will read it for. Empty for a text read without points. */
    rubric: z.array(rubricPointSchema).max(MOST_POINTS).default([]),
    textKind: z.enum(WRITING_KINDS).nullable().default(null),
    texts: textsFirstSchema,
  }),
  z.strictObject({ kind: z.literal("readAloud"), textId: uuidSchema() }),
  z.strictObject({
    ...written,
    accepts: z.array(z.enum(FILE_ANSWERS)).min(1),
    kind: z.literal("file"),
    texts: textsFirstSchema,
  }),
]);

type GivenWork = z.infer<typeof givenWorkSchema>;

/** `isShared` is false for one somebody keeps to themselves, which only its own school may give. */
async function loadLesson(lessonId: string) {
  const [isShared, version] = await Promise.all([
    isSharedLesson(lessonId),
    readCurrentLessonVersion(lessonId),
  ]);

  const loaded = version ? await loadToPlay({ lessonId, version }) : null;
  return loaded && version ? { isShared, kind: "lesson" as const, ...loaded, version } : null;
}

async function loadPractice({ itemIds, skillId }: Extract<GivenWork, { kind: "practice" }>) {
  const [skill, copied] = await Promise.all([
    readPracticeSkill(skillId),
    copyBankQuestions(itemIds),
  ]);

  const askable = new Set(skill?.candidates.map(({ id }) => id));
  const isAsked = itemIds.every((id) => askable.has(id)) && copied.length > 0;
  return skill && isAsked ? { copied, kind: "practice" as const, title: skill.name } : null;
}

/** An author's words are the ones we have, whoever sends them. */
async function loadText(given: GivenText) {
  if (!("textId" in given)) {
    return { ...given, author: null, source: null };
  }

  const text = await readReadingText(given.textId);
  return text && { author: text.author, source: text.source, text: text.text, title: text.title };
}

/** Null when one of the texts to read first isn't there. */
async function loadTexts<Work extends { texts: GivenText[] }>(work: Work) {
  const found = await Promise.all(work.texts.map((text) => loadText(text)));
  const texts = found.filter((text) => text !== null);
  return texts.length === found.length ? { ...work, texts } : null;
}

async function loadWork(work: GivenWork) {
  if (work.kind === "lesson") {
    return loadLesson(work.lessonId);
  }

  if (work.kind === "readAloud") {
    const text = await readReadingText(work.textId);
    return text && { ...text, kind: work.kind };
  }

  return work.kind === "practice" ? loadPractice(work) : loadTexts(work);
}

type Loaded = NonNullable<Awaited<ReturnType<typeof loadWork>>>;

/** Whether someone this old may have it. What a teacher asks for in their own words, and what's read aloud to them, is theirs to judge. */
function suits(loaded: Loaded, age: number | null): boolean {
  if (loaded.kind !== "lesson" && loaded.kind !== "practice") {
    return true;
  }

  const stages =
    loaded.kind === "lesson" ? [loaded.stage] : loaded.copied.map(({ stage }) => stage);

  return age !== null && stages.every((stage) => isOldEnough({ age, stage }));
}

/** What's saved: a copy of the questions, so nothing written later moves what was given. */
function toSaved({
  id,
  language,
  loaded,
  ready,
}: {
  id: string;
  language: string;
  loaded: Loaded;
  /** What a text may be read for that's ours. */
  ready: ReturnType<typeof listReadyPoints>;
}) {
  switch (loaded.kind) {
    case "lesson":
      return {
        content: toLessonContent(loaded.lesson),
        lessonId: loaded.lesson.id,
        lessonVersion: loaded.version,
        title: null,
      };
    case "practice": {
      const questions = loaded.copied.map(({ question }) => question);
      const version = makeVersion({ assignmentId: id, letter: FIRST_VERSION, questions });

      return {
        content: { questions, versions: { [FIRST_VERSION]: version } },
        title: loaded.title,
      };
    }
    case "writing": {
      const { prompt, rubric, textKind, texts, title } = loaded;

      return {
        content: {
          language,
          prompt,
          rubric: rubric.map((point) => ({
            ...point,
            id: randomUUID(),
            key: keepReadyKey({ point, ready }),
          })),
          textKind,
          texts,
        },
        title,
      };
    }
    case "readAloud": {
      const { author, language: spoken, text, title } = loaded;
      return { content: { author, language: spoken, text, title }, title };
    }
    case "file":
      return {
        content: { accepts: loaded.accepts, prompt: loaded.prompt, texts: loaded.texts },
        title: loaded.title,
      };
    default:
      return loaded satisfies never;
  }
}

/** Whether this school has it to give: a lesson another keeps to itself isn't there. */
async function isTheirs({ db, loaded }: { db: SchoolsDb; loaded: Loaded }): Promise<boolean> {
  return (
    loaded.kind !== "lesson" ||
    mayUseLesson({ db, isShared: loaded.isShared, lessonId: loaded.lesson.id })
  );
}

/** A lesson, practice, writing, a file or a text to read aloud, for a class or some of it, by a day or any day. */
export const giveWork = defineSchoolChange({
  alsoChanges: ["learning"],
  area: "work",
  input: z.strictObject({
    classSubjectId: uuidSchema(),
    /** Null for any day. */
    dueOn: z.iso.date().nullable(),
    /** Empty for the whole class, or all of it that's old enough. */
    enrollmentIds: z.array(uuidSchema()),
    work: givenWorkSchema,
  }),
  load: ({ work }) => loadWork(work),
  name: "giveWork",
  needsLessons: true,
  output: z.object({ assignmentId: uuidSchema() }),
  run: async (
    { actor, db, loaded, now, school, target },
    { classSubjectId, dueOn, enrollmentIds },
  ) => {
    const { classId } = target;

    if (!classId || !loaded || !(await isTheirs({ db, loaded }))) {
      return refuse("notThere");
    }

    const given = await readClassToGive({ classId, db, now, school });

    const isOffered =
      loaded.kind !== "readAloud" ||
      isToolForGrades({ grades: given.grades, school, tool: "readAloud" });

    if (!isOffered) {
      return refuse("notThere");
    }

    if (!given.isYearOpen) {
      return refuse("yearClosed");
    }

    const receivers = pickReceivers({ enrollmentIds, given });

    if (!receivers) {
      return refuse("nobody");
    }

    const isForClass = enrollmentIds.length === 0;
    const oldEnough = receivers.filter(({ age }) => suits(loaded, age));
    const isForAll = oldEnough.length === receivers.length;

    // In a class of several grades, what's for everyone leaves out only who's too young for it.
    if (oldEnough.length === 0 || (!isForAll && !isForClass)) {
      return refuse("tooOldForThem");
    }

    const ids = isForClass && isForAll ? [] : oldEnough.map(({ id: enrollmentId }) => enrollmentId);

    if (dueOn && dueOn < given.today) {
      return refuse("dayPassed");
    }

    const id = randomUUIDv7();
    const [language = "en"] = given.rules.languages;
    const { content, ...saved } = toSaved({ id, language, loaded, ready: listReadyPoints(given) });

    await db
      .insert(tables.assignments)
      .values({
        ...saved,
        classId,
        classSubjectId,
        content: toJson(assignmentContentSchemas[loaded.kind].parse(toJson(content))),
        dueAt: toDueAt({ dueOn, timeZone: school.timeZone }),
        enrollmentIds: ids,
        givenById: actor.personId,
        id,
        kind: loaded.kind,
        ...(isForClass && !isForAll && { rules: WHOLE_CLASS_RULES }),
      });

    if (loaded.kind === "lesson") {
      const { lesson, version } = loaded;
      await pinLesson({ db, lessonId: lesson.id, version, yearEnds: given.yearEnds });
      await oweNextUnit(db, { classSubjectId, now });
    }

    return {
      after: { dueOn, kind: loaded.kind, title: saved.title, to: ids.length },
      before: null,
      output: { assignmentId: id },
    };
  },
  starts: (_done, { work }) => {
    if (work.kind === "lesson") {
      startWritingLessons();
    }
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

/** Undoes giving it, while no student has opened it and it has no grade. After that it's theirs too. */
export const takeBackWork = defineSchoolChange({
  alsoChanges: ["learning", "marks"],
  area: "work",
  input: z.strictObject({ assignmentId: uuidSchema() }),
  name: "takeBackWork",
  output: z.object({ takenBack: z.boolean() }),
  run: async ({ db, may }, { assignmentId }) => {
    // Held, so a student who opens it at this moment waits to find it gone.
    await db.execute(sql`SELECT id FROM assignments WHERE id = ${assignmentId}::uuid FOR UPDATE`);

    const { classSubject, classSubjectId, givenById, kind, title } = await readAssignment(
      db,
      assignmentId,
    );

    if (classSubject.schoolClass.year.state !== "open") {
      return refuse("yearClosed");
    }

    // The class's next lesson is nobody's to take back.
    if (
      !givenById ||
      (await db.$count(tables.works, eq(tables.works.assignmentId, assignmentId))) > 0
    ) {
      return refuse("started");
    }

    await db.execute(
      sql`SELECT id FROM class_subjects WHERE id = ${classSubjectId}::uuid FOR UPDATE`,
    );

    const columns = await readWorkColumns(db, assignmentId);

    if (columns.isGraded) {
      return refuse("graded");
    }

    // Its column goes with it, which is for whoever may change the class's grades.
    if (columns.titles.length > 0 && !may("change", "marks")) {
      return refuse("inGrades");
    }

    await dropWorkColumns(db, columns);

    foundRow(
      await db
        .delete(tables.assignments)
        .where(eq(tables.assignments.id, assignmentId))
        .returning({ id: tables.assignments.id }),
    );

    return {
      after: { takenBack: true },
      before: { columns: columns.titles, kind, title },
      output: { takenBack: true },
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});

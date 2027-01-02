import "server-only";
import { randomUUID } from "node:crypto";
import { type Work, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type SchoolActor, defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { areRecordsHeld } from "../data/hold-records";
import { deleteSchoolFiles } from "../data/school-files";
import { readName } from "../places/read-name";
import { type AssignmentContent } from "../work/assignment-content";
import { claimFile, claimedFileSchema, shownFileSchema, toShownFiles } from "../work/hand-in-task";
import { saveWork } from "../work/save-work";
import { toJson } from "../work/to-json";
import { type WorkDecision, readWorkDecision } from "../work/work-decision";
import { WORK_FILE_ENDINGS } from "../work/work-file-names";
import { readEarlyClass } from "./early-class";
import { EARLY_CHECK, readStagesRow } from "./early-writing";
import { getRoundStart } from "./see-class-stages";

const childSchema = z.strictObject({ classSubjectId: uuidSchema(), enrollmentId: uuidSchema() });

type EarlyClass = NonNullable<Awaited<ReturnType<typeof readEarlyClass>>>;

/** The check these days are part of, or a new one. Whoever held the subject is the only one making it. */
async function holdRound({
  db,
  early: { given, key, language, stages, subject },
  now,
}: {
  db: SchoolsDb;
  early: EarlyClass;
  now: Date;
}) {
  const open = await db.query.assignments.findFirst({
    orderBy: { createdAt: "desc" },
    where: { ...EARLY_CHECK, classSubjectId: subject.id, createdAt: { gt: getRoundStart(now) } },
  });

  const row = open && readStagesRow(open.content);

  if (open && row?.key === key) {
    return { assignmentId: open.id, row };
  }

  const point = {
    code: null,
    criterion: "",
    description: "",
    id: randomUUID(),
    key,
    stages,
    steps: null,
  };

  const content: AssignmentContent<"writing"> = {
    language,
    prompt: "",
    rubric: [point],
    textKind: null,
    texts: [],
  };

  const { id } = foundRow(
    await db
      .insert(tables.assignments)
      .values({
        classId: given.schoolClass.id,
        classSubjectId: subject.id,
        content: toJson(content),
        createdAt: now,
        kind: "writing",
      })
      .returning({ id: tables.assignments.id }),
  );

  return { assignmentId: id, row: point };
}

/** One child's page in this check, held. A class of 25 is saved one child after another, and each has one. */
async function holdPage({
  actor,
  classId,
  db,
  enrollmentId,
  now,
  school,
  subjectId,
}: {
  actor: SchoolActor;
  classId: string | null;
  db: SchoolsDb;
  enrollmentId: string;
  now: Date;
  school: SchoolFacts;
  subjectId: string;
}) {
  await db.execute(sql`SELECT id FROM class_subjects WHERE id = ${subjectId}::uuid FOR UPDATE`);

  const early = classId
    ? await readEarlyClass({ action: "change", actor, classId, db, now, school })
    : null;

  const student = early?.enrollments.find(({ id }) => id === enrollmentId);

  if (!early || !student || early.subject.id !== subjectId) {
    return refuse("notTheirs");
  }

  const { assignmentId, row } = await holdRound({ db, early, now });
  const ofChild = { assignmentId, enrollmentId };

  // One page for each child in a check: a stage put right is the same page, with its photo.
  await db
    .insert(tables.works)
    .values({ ...ofChild, classId: student.classId, personId: student.personId, startedAt: now })
    .onConflictDoNothing();

  const work = foundRow(await db.query.works.findFirst({ where: ofChild }));
  return { language: early.language, row, work };
}

type Page = Awaited<ReturnType<typeof holdPage>>;

function readStage({ language, row, work }: Page, saved: Pick<Work, "decision"> = work) {
  const level = readWorkDecision(saved)?.points?.[0]?.level;
  const name = level ? row.stages[level - 1]?.name : null;
  return name ? readName({ language, languages: [language], name }) : null;
}

/** What a teacher sees in one child's page. Null takes it back, and what a family saw goes with it. */
export const saveStage = defineSchoolChange({
  alsoChanges: ["learning"],
  area: "work",
  input: childSchema.extend({ stageKey: z.string().nullable() }),
  name: "saveStage",
  needsLessons: true,
  output: z.object({ workId: uuidSchema() }),
  run: async ({ actor, db, now, school, target }, { classSubjectId, enrollmentId, stageKey }) => {
    const asked = { actor, classId: target.classId, db, enrollmentId, now, school };
    const page = await holdPage({ ...asked, subjectId: classSubjectId });
    const { row, work } = page;
    const level = row.stages.findIndex(({ key }) => key === stageKey) + 1;

    if (stageKey !== null && level === 0) {
      return refuse("unknownStage");
    }

    const decision: WorkDecision | null =
      stageKey === null
        ? null
        : {
            again: false,
            byId: actor.personId,
            points: [{ id: row.id, level, reason: "", span: null }],
          };

    const isSame = readWorkDecision(work)?.points?.[0]?.level === decision?.points?.[0]?.level;

    const saved = isSame
      ? work
      : await saveWork(db, {
          id: work.id,
          set: {
            decision: decision && toJson(decision),
            finishedAt: decision && now,
            // Their family saw another one.
            sentAt: null,
            state: decision ? "finished" : "started",
          },
        });

    return {
      after: { enrollmentId, stage: readStage(page, saved) },
      before: { enrollmentId, stage: readStage(page) },
      output: { workId: work.id },
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

/**
 * The page itself. Another photo takes the place of the first, and `ending` is null to take it out. Either way their
 * teacher shows the family again, and neither is done while the child's records are held.
 */
export const setStagePhoto = defineSchoolChange({
  alsoChanges: ["learning"],
  area: "work",
  /** `storeStagePhoto` stores the file where the answer says. */
  input: childSchema.extend({ ending: z.enum(WORK_FILE_ENDINGS).nullable() }),
  name: "setStagePhoto",
  needsLessons: true,
  output: z.object({
    claimed: claimedFileSchema.nullable(),
    files: z.array(shownFileSchema),
    /** What the new one takes the place of, once it's stored. */
    replaced: z.array(z.string()),
    workId: uuidSchema(),
  }),
  run: async ({ actor, db, now, school, target }, { classSubjectId, ending, enrollmentId }) => {
    const asked = { actor, classId: target.classId, db, enrollmentId, now, school };

    const isHeld = await areRecordsHeld(db, {
      now,
      schoolId: school.id,
      shown: { id: enrollmentId },
    });

    const { work } = await holdPage({ ...asked, subjectId: classSubjectId });

    if (isHeld && work.fileUrls.length > 0) {
      return refuse("held");
    }

    const claimed =
      ending &&
      claimFile({
        accepts: ["photo"],
        ending,
        schoolId: school.id,
        work: { ...work, fileUrls: [] },
      });

    if (!claimed) {
      await deleteSchoolFiles({ paths: work.fileUrls, schoolId: school.id });
    }

    const fileUrls = claimed ? [claimed.pathname] : [];
    const replaced = claimed ? work.fileUrls : [];

    foundRow(
      await db
        .update(tables.works)
        // What's there stays first, and shown, until the new one is stored.
        .set({ fileUrls: [...replaced, ...fileUrls], ...(!claimed && { sentAt: null }) })
        .where(eq(tables.works.id, work.id))
        .returning({ id: tables.works.id }),
    );

    return {
      after: { enrollmentId, files: fileUrls.length },
      before: { enrollmentId, files: work.fileUrls.length },
      output: { claimed, files: toShownFiles({ fileUrls }), replaced, workId: work.id },
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

const MOST_SHOWN = 100;

/** Lets each child's own family see a check, or stops it. Nobody else's family ever does. */
export const showStages = defineSchoolChange({
  alsoChanges: ["learning"],
  area: "work",
  input: z.strictObject({
    classSubjectId: uuidSchema(),
    isShown: z.boolean(),
    workIds: z.array(uuidSchema()).min(1).max(MOST_SHOWN),
  }),
  isOnPhone: true,
  name: "showStages",
  needsLessons: true,
  output: z.object({ workIds: z.array(uuidSchema()) }),
  run: async ({ db, now, school }, { classSubjectId, isShown, workIds }) => {
    if (!school.keepsRecords) {
      return refuse("notKept");
    }

    const works = await db.query.works.findMany({
      where: {
        assignment: { ...EARLY_CHECK, classSubjectId },
        id: { in: workIds },
        sentAt: isShown ? { isNull: true } : { isNotNull: true },
        state: "finished",
      },
    });

    const ids = works.map(({ id }) => id);

    await db
      .update(tables.works)
      .set({ sentAt: isShown ? now : null })
      .where(matching.works({ id: { in: ids } }));

    return {
      after: { familySees: isShown, students: ids.length },
      before: { familySees: !isShown, students: ids.length },
      output: { workIds: ids },
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

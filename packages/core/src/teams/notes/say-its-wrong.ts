import "server-only";
import { prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { isCompanyFile } from "../../brands/documents/_utils/company-file";
import { openUploadPlace } from "../../brands/documents/register-document";
import { defineOwnChange, defineOwnRead } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { findGiven } from "../lessons/given";
import { oweMessage } from "../messages/owe-message";
import { findTeachableCourse } from "../trainings/find-teachable-course";
import { findKeeper } from "./find-notes";

const MAX_WORDS = 1000;
const MAX_FILE_NAME = 200;
const MAX_PATHNAME = 500;

/** Who will read what they're about to write, so the button can say it. */
export const seeWhoKeeps = defineOwnRead({
  input: z.strictObject({ givenId: uuidSchema() }),
  name: "seeWhoKeeps",
  output: z.object({ keeper: z.string().nullable() }),
  run: async ({ actor: { organizationId }, db }, { givenId }) => {
    const given = await findGiven(db, givenId);

    if (!given) {
      return notThere();
    }

    const { keeperId } = given.training;
    const keeper = await findKeeper(prisma, { keeperId, organizationId });
    return { keeper: keeper?.name ?? null };
  },
});

/** A place for one photo, which the browser sends straight to our private storage. */
export const openNotePhoto = defineOwnRead({
  input: z.strictObject({ fileName: z.string().trim().min(1).max(MAX_FILE_NAME) }),
  name: "openNotePhoto",
  output: z.object({
    headers: z.record(z.string(), z.string()),
    pathname: z.string(),
    url: z.string(),
  }),
  run: ({ actor: { organizationId } }, { fileName }) =>
    openUploadPlace({ fileName, organizationId }),
});

/** "This isn't how we do it": it reaches whoever keeps the course, on the screen it's about. */
export const sayItsWrong = defineOwnChange({
  input: z.strictObject({
    givenId: uuidSchema(),
    lessonId: uuidSchema(),
    /** Made up by the page once, so the same words sent twice are one note. */
    noteId: uuidSchema(),
    photo: z.string().min(1).max(MAX_PATHNAME).optional(),
    showsName: z.boolean(),
    stepId: uuidSchema().optional(),
    words: z.string().trim().min(1).max(MAX_WORDS),
  }),
  name: "sayItsWrong",
  output: z.object({
    isNew: z.boolean(),
    /** The lesson is Zoonk's own, so we have to hear it too. */
    isOurs: z.boolean(),
    to: z.string().nullable(),
  }),
  run: async ({ actor: { organizationId }, db, tx }, { givenId, noteId, photo, ...said }) => {
    const { lessonId, showsName, stepId, words } = said;
    const given = await findGiven(db, givenId);

    if (!given || (photo && !isCompanyFile({ organizationId, pathname: photo }))) {
      return notThere();
    }

    const { id: trainingId, keeperId } = given.training;
    const editions = await db.teamsEdition.findMany({ where: { trainingId } });

    const courses = await Promise.all(
      editions.map((edition) => findTeachableCourse(tx, { ...edition, organizationId })),
    );

    const started = await db.teamsOwnPart.count({ where: { lessonId, trainingId } });
    const course = courses.find((one) => one?.lessons.some(({ id }) => id === lessonId));

    if (!course && started === 0) {
      return notThere();
    }

    const keeper = await findKeeper(tx, { keeperId, organizationId });
    const answered = { isOurs: course?.isOwn === false, to: keeper?.name ?? null };

    if (await db.teamsNote.findFirst({ where: { id: noteId } })) {
      return { ...answered, isNew: false };
    }

    await db.teamsNote.create({
      data: {
        id: noteId,
        kind: "wrong",
        lessonId,
        photoUrl: photo ?? null,
        showsName,
        stepId: stepId ?? null,
        toId: keeper?.id ?? null,
        trainingId,
        words,
      },
    });

    if (keeper) {
      await oweMessage(tx, { about: noteId, kind: "wrong", personId: keeper.id });
    }

    return { ...answered, isNew: true };
  },
});

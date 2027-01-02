import { asc, db } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { defineTeamsRead } from "../access/define-teams-capability";
import { holdsNeed } from "../access/teams-actor";
import { KEPT_DOCUMENTS, getDocumentTitle } from "../documents/list-documents";
import { findLawCourses } from "../library/find-law-courses";
import { PICTURED_SITUATION, PICTURED_TRAINING, readPictures } from "../pictures/read-pictures";
import { wayTaughtSchema } from "../required/_utils/way-taught";
import { REQUIRED_TRAININGS } from "../required/list-required";
import { KEPT_TRAININGS } from "../trainings/list-trainings";
import { pickFew, pickTitled, searchInput } from "./search-contract";

const foundSchema = z.object({
  id: uuidSchema(),
  picture: lessonIconSchema.nullable(),
  title: z.string(),
});

/** It says nothing of who did what. */
export const searchMade = defineTeamsRead({
  input: searchInput,
  name: "searchMade",
  needs: "writes",
  output: z.object({
    courses: z.array(foundSchema.extend({ isReady: z.boolean(), isRequired: z.boolean() })),
    documents: z.array(z.object({ id: uuidSchema(), isFile: z.boolean(), title: z.string() })),
    /** Courses on laws that aren't on the company's list yet. */
    laws: z.array(
      z.object({
        cardId: z.string(),
        picture: lessonIconSchema.nullable(),
        taught: wayTaughtSchema,
        title: z.string(),
      }),
    ),
    practices: z.array(foundSchema),
    /** Only for whoever has the Required page. To anybody else who writes, they're courses. */
    required: z.array(foundSchema),
  }),
  reach: "company",
  run: async ({ actor, db: client }, { search }) => {
    const [trainings, required, situations, documents, laws] = await Promise.all([
      client.query.teamsTrainings.findMany({
        columns: { ...PICTURED_TRAINING, id: true, state: true, title: true },
        orderBy: (row) => [asc(row.title), asc(row.id)],
        where: KEPT_TRAININGS,
      }),
      holdsNeed(actor, "runs")
        ? client.query.teamsTrainings.findMany({ columns: { id: true }, where: REQUIRED_TRAININGS })
        : [],
      client.query.teamsSituations.findMany({
        columns: { ...PICTURED_SITUATION, id: true, title: true },
        orderBy: (row) => [asc(row.title), asc(row.id)],
      }),
      db.query.brandDocuments.findMany({
        columns: { id: true, origin: true, replacementTitle: true, state: true, title: true },
        orderBy: (row) => [asc(row.title), asc(row.id)],
        where: { ...KEPT_DOCUMENTS, organizationId: actor.organizationId },
      }),
      findLawCourses(client, { mayAdd: holdsNeed(actor, "runs"), words: search }),
    ]);

    const requiredIds = new Set(required.map(({ id }) => id));

    const [courses, asked, practices] = [
      pickTitled(
        trainings.filter(({ id }) => !requiredIds.has(id)),
        search,
      ),
      pickTitled(
        trainings.filter(({ id }) => requiredIds.has(id)),
        search,
      ),
      pickTitled(situations, search),
    ];

    const pictureOf = await readPictures([...courses, ...asked, ...practices]);

    return {
      courses: courses.map((course) => ({
        id: course.id,
        isReady: course.state === "ready",
        isRequired: course.cardId !== null,
        picture: pictureOf(course),
        title: course.title,
      })),
      documents: pickTitled(
        documents.map((document) => ({
          id: document.id,
          isFile: document.origin === "upload",
          title: getDocumentTitle(document),
        })),
        search,
      ),
      laws: pickFew(laws.filter(({ trainingId }) => trainingId === null)),
      practices: practices.map((practice) => ({
        id: practice.id,
        picture: pictureOf(practice),
        title: practice.title,
      })),
      required: asked.map((training) => ({
        id: training.id,
        picture: pictureOf(training),
        title: training.title,
      })),
    };
  },
  tool: false,
});

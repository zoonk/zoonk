import { asc, db } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { holdsNeed } from "../access/teams-actor";
import { KEPT_DOCUMENTS, getDocumentTitle } from "../documents/list-documents";
import { findLawCourses } from "../library/find-law-courses";
import { wayHereSchema } from "../required/_utils/way-taught";
import { REQUIRED_TRAININGS } from "../required/list-required";
import { KEPT_TRAININGS } from "../trainings/list-trainings";
import { pickFew, pickTitled, searchInput } from "./search-contract";

const foundSchema = z.object({ id: uuidSchema(), title: z.string() });

/** It says nothing of who did what. */
export const searchMade = defineTeamsRead({
  input: searchInput,
  name: "searchMade",
  needs: "writes",
  output: z.object({
    courses: z.array(foundSchema.extend({ isReady: z.boolean(), isRequired: z.boolean() })),
    documents: z.array(foundSchema.extend({ isFile: z.boolean() })),
    /** Courses on laws that aren't on the company's list yet. */
    laws: z.array(z.object({ cardId: z.string(), taught: wayHereSchema, title: z.string() })),
    practices: z.array(foundSchema),
    /** Only for whoever has the Required page. To anybody else who writes, they're courses. */
    required: z.array(foundSchema),
  }),
  reach: "company",
  run: async ({ actor, db: client }, { search }) => {
    const [trainings, required, situations, documents, laws] = await Promise.all([
      client.query.teamsTrainings.findMany({
        columns: { cardId: true, id: true, state: true, title: true },
        orderBy: (row) => [asc(row.title), asc(row.id)],
        where: KEPT_TRAININGS,
      }),
      holdsNeed(actor, "runs")
        ? client.query.teamsTrainings.findMany({ columns: { id: true }, where: REQUIRED_TRAININGS })
        : [],
      client.query.teamsSituations.findMany({
        columns: { id: true, title: true },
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

    return {
      courses: pickTitled(
        trainings.filter(({ id }) => !requiredIds.has(id)),
        search,
      ).map(({ cardId, id, state, title }) => ({
        id,
        isReady: state === "ready",
        isRequired: cardId !== null,
        title,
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
      practices: pickTitled(situations, search),
      required: pickTitled(
        trainings.filter(({ id }) => requiredIds.has(id)),
        search,
      ),
    };
  },
  tool: false,
});

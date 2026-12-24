import { prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { holdsNeed } from "../access/teams-actor";
import { KEPT_DOCUMENTS, getDocumentTitle } from "../documents/list-documents";
import { REQUIRED_TRAININGS } from "../required/list-required";
import { KEPT_TRAININGS } from "../trainings/list-trainings";
import { pickTitled, searchInput } from "./search-contract";

const foundSchema = z.object({ id: uuidSchema(), title: z.string() });

/** What the company makes and gives, by name, as its own lists have it. It says nothing of who did what. */
export const searchMade = defineTeamsRead({
  input: searchInput,
  name: "searchMade",
  needs: "writes",
  output: z.object({
    courses: z.array(
      foundSchema.extend({
        /** False for a draft, which nobody was given. */
        isReady: z.boolean(),
        isRequired: z.boolean(),
      }),
    ),
    documents: z.array(foundSchema.extend({ isFile: z.boolean() })),
    practices: z.array(foundSchema),
    /** Only for whoever has the Required page. To anybody else who writes, they're courses. */
    required: z.array(foundSchema),
  }),
  reach: "company",
  run: async ({ actor, db }, { search }) => {
    const [trainings, required, situations, documents] = await Promise.all([
      db.teamsTraining.findMany({
        orderBy: [{ title: "asc" }, { id: "asc" }],
        select: { cardId: true, id: true, state: true, title: true },
        where: KEPT_TRAININGS,
      }),
      holdsNeed(actor, "runs")
        ? db.teamsTraining.findMany({ select: { id: true }, where: REQUIRED_TRAININGS })
        : [],
      db.teamsSituation.findMany({
        orderBy: [{ title: "asc" }, { id: "asc" }],
        select: { id: true, title: true },
      }),
      prisma.brandDocument.findMany({
        orderBy: [{ title: "asc" }, { id: "asc" }],
        select: { id: true, origin: true, replacementTitle: true, state: true, title: true },
        where: { ...KEPT_DOCUMENTS, organizationId: actor.organizationId },
      }),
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
      practices: pickTitled(situations, search),
      required: pickTitled(
        trainings.filter(({ id }) => requiredIds.has(id)),
        search,
      ),
    };
  },
  tool: false,
});

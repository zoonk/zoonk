import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { readReadySituations } from "../../practice/list-practices";
import { defineOwnRead } from "../access/define-teams-capability";
import { readOwnProofs } from "../proof/sent-certificates";
import { readMyCourses } from "../today/see-my-courses";
import { pickTitled, searchInput } from "./search-contract";

/** What's somebody's own to open, by name: the lists of their Courses, Practice and Certificates pages. */
export const searchOwn = defineOwnRead({
  input: searchInput,
  name: "searchOwn",
  output: z.object({
    certificates: z.array(
      z.object({ code: z.string().nullable(), id: uuidSchema(), title: z.string() }),
    ),
    /** `givenId` is the work, or an open course's own id. */
    courses: z.array(
      z.object({
        givenId: uuidSchema(),
        isGiven: z.boolean(),
        isRequired: z.boolean(),
        title: z.string(),
      }),
    ),
    practices: z.array(
      z.object({ situationId: uuidSchema(), title: z.string(), workId: uuidSchema().nullable() }),
    ),
  }),
  run: async ({ actor, db, now }, { search }) => {
    const [courses, situations, proofs] = await Promise.all([
      readMyCourses({ actor, db, now }, (some) => pickTitled(some, search)),
      readReadySituations(db),
      readOwnProofs(db),
    ]);

    return {
      certificates: pickTitled(proofs, search),
      courses: [
        ...courses.given.map(({ id, isRequired, title }) => ({
          givenId: id,
          isGiven: true,
          isRequired,
          title,
        })),
        ...courses.open.map(({ training }) => ({
          givenId: training.id,
          isGiven: false,
          isRequired: training.cardId !== null,
          title: training.title,
        })),
      ],
      practices: [
        ...pickTitled(
          situations.given.map(({ situation, work }) => ({
            situationId: situation.id,
            title: situation.title,
            workId: work.id,
          })),
          search,
        ),
        ...pickTitled(situations.others, search).map(({ id, title }) => ({
          situationId: id,
          title,
          workId: null,
        })),
      ],
    };
  },
});

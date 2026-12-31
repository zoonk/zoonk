import { type Filter, desc, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange, defineTeamsRead } from "../teams/access/define-teams-capability";
import { matching } from "../teams/access/matching";
import { notThere } from "../teams/access/teams-answer";
import { oweMessage } from "../teams/messages/owe-message";
import { shownPersonSchema } from "../teams/people/person-look-contract";
import { shownWordsSchema } from "./show-practice";

const MAX_ANSWER = 1000;

/** Nobody else's practices, whatever their role. */
export const listShownToMe = defineTeamsRead({
  input: z.strictObject({}),
  name: "listShownToMe",
  needs: "works",
  output: z.object({
    shown: z.array(
      z.object({
        by: shownPersonSchema,
        id: uuidSchema(),
        isAnswered: z.boolean(),
        title: z.string(),
      }),
    ),
  }),
  reach: "people",
  run: async ({ actor, db, now }) => {
    const shown = await db.query.teamsShownPractices.findMany({
      orderBy: (row) => [desc(row.createdAt), desc(row.id)],
      where: { toId: actor.personId, until: { gt: now } },
      with: { person: { columns: { name: true } } },
    });

    const lookOf = await db.findLooks(shown.map(({ personId }) => personId));

    return {
      shown: shown.map(({ answeredAt, id, person, personId, words }) => ({
        by: { id: personId, look: lookOf(personId), name: person.name },
        id,
        isAnswered: answeredAt !== null,
        title: shownWordsSchema.parse(words).title,
      })),
    };
  },
  tool: false,
});

export const seeShownPractice = defineTeamsRead({
  input: z.strictObject({ shownId: uuidSchema() }),
  name: "seeShownPractice",
  needs: "works",
  output: z.object({
    answer: z.string().nullable(),
    answerLine: z.int().nullable(),
    by: shownPersonSchema,
    id: uuidSchema(),
    words: shownWordsSchema,
  }),
  reach: "people",
  run: async ({ actor, db, now }, { shownId }) => {
    const shown = await db.query.teamsShownPractices.findFirst({
      where: { id: shownId, toId: actor.personId, until: { gt: now } },
      with: { person: { columns: { name: true } } },
    });

    if (!shown) {
      return notThere();
    }

    const { answer, answerLine, id, person, personId, words } = shown;
    const lookOf = await db.findLooks([personId]);

    return {
      answer,
      answerLine,
      by: { id: personId, look: lookOf(personId), name: person.name },
      id,
      words: shownWordsSchema.parse(words),
    };
  },
  tool: false,
});

/** The company's history hears that it was said, never what. */
export const answerShownPractice = defineTeamsChange({
  input: z.strictObject({
    answer: z.string().trim().min(1).max(MAX_ANSWER),
    line: z.int().min(0),
    shownId: uuidSchema(),
  }),
  name: "answerShownPractice",
  needs: "works",
  output: z.object({ shownId: uuidSchema() }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { answer, line, shownId }) => {
    const where = {
      id: shownId,
      toId: actor.personId,
      until: { gt: now },
    } satisfies Filter<"teamsShownPractices">;

    const shown = await db.query.teamsShownPractices.findFirst({ where });

    if (!shown || !shownWordsSchema.parse(shown.words).lines[line]) {
      return notThere();
    }

    await db
      .update(tables.teamsShownPractices)
      .set({ answer, answerLine: line, answerSeenAt: null, answeredAt: now })
      .where(matching.teamsShownPractices(where));

    await oweMessage(tx, { about: shownId, kind: "shownAnswer", personId: shown.personId });

    return {
      aboutId: shown.personId,
      after: { answered: true },
      before: { answered: shown.answeredAt !== null },
      output: { shownId },
    };
  },
  tool: false,
});

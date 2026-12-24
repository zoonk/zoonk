import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange, defineTeamsRead } from "../teams/access/define-teams-capability";
import { notThere } from "../teams/access/teams-answer";
import { oweMessage } from "../teams/messages/owe-message";
import { shownWordsSchema } from "./show-practice";

const MAX_ANSWER = 1000;

/** The practices people chose to show whoever is asking. Nobody else's, whatever their role. */
export const listShownToMe = defineTeamsRead({
  input: z.strictObject({}),
  name: "listShownToMe",
  needs: "works",
  output: z.object({
    shown: z.array(
      z.object({ by: z.string(), id: uuidSchema(), isAnswered: z.boolean(), title: z.string() }),
    ),
  }),
  reach: "people",
  run: async ({ actor, db, now }) => {
    const shown = await db.teamsShownPractice.findMany({
      include: { person: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      where: { toId: actor.personId, until: { gt: now } },
    });

    return {
      shown: shown.map(({ answeredAt, id, person, words }) => ({
        by: person.name,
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
    by: z.string(),
    byId: uuidSchema(),
    id: uuidSchema(),
    words: shownWordsSchema,
  }),
  reach: "people",
  run: async ({ actor, db, now }, { shownId }) => {
    const shown = await db.teamsShownPractice.findFirst({
      include: { person: { select: { name: true } } },
      where: { id: shownId, toId: actor.personId, until: { gt: now } },
    });

    if (!shown) {
      return notThere();
    }

    const { answer, answerLine, id, person, personId, words } = shown;

    return {
      answer,
      answerLine,
      by: person.name,
      byId: personId,
      id,
      words: shownWordsSchema.parse(words),
    };
  },
  tool: false,
});

/** One thing said back, beside a line. The company's history hears that it was said, never what. */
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
    const where = { id: shownId, toId: actor.personId, until: { gt: now } };
    const shown = await db.teamsShownPractice.findFirst({ where });

    if (!shown || !shownWordsSchema.parse(shown.words).lines[line]) {
      return notThere();
    }

    await db.teamsShownPractice.updateMany({
      data: { answer, answerLine: line, answerSeenAt: null, answeredAt: now },
      where,
    });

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

import "server-only";
import { getBillCurrency } from "@zoonk/company-prices/bill-currencies";
import { type TeamsPerson } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsRead } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { type GivenThing, givenThingSchema, givenToSchema } from "./_utils/give-contract";
import { checkTargets, reachedWhere } from "./_utils/reach-people";

const FACES = 3;

const namedSchema = z.object({ id: uuidSchema(), name: z.string() });

const languageSchema = z.object({
  /** Whether what's given is ready in it. */
  isReady: z.boolean(),
  language: z.string(),
  people: z.int(),
});

/** Whom this person can give to, for the sheet's list. */
export const listTargets = defineTeamsRead({
  input: z.strictObject({}),
  name: "listTargets",
  needs: "leads",
  output: z.object({
    /** Null for whoever leads a team and can't give to everybody. */
    everyone: z.int().nullable(),
    groups: z.array(
      namedSchema.extend({ faces: z.array(namedSchema), people: z.int().nonnegative() }),
    ),
  }),
  reach: "people",
  run: async ({ actor, db }) => {
    const works = reachedWhere({ kind: "everyone" });
    const mayGiveToAll = actor.role === "runs" || actor.role === "owns";

    const [groups, everyone] = await Promise.all([
      db.teamsGroup.findMany({
        include: {
          _count: { select: { people: { where: { person: works } } } },
          people: {
            include: { person: { select: { id: true, name: true } } },
            orderBy: [{ leads: "desc" }, { person: { name: "asc" } }, { personId: "asc" }],
            take: FACES,
            where: { person: works },
          },
        },
        orderBy: [{ name: "asc" }, { id: "asc" }],
      }),
      mayGiveToAll ? db.teamsPerson.count({ where: works }) : null,
    ]);

    return {
      everyone,
      groups: groups.map(({ _count, id, name, people }) => ({
        faces: people.map(({ person }) => person),
        id,
        name,
        people: _count.people,
      })),
    };
  },
  tool: false,
});

/** Who already did this version, or has it open, so giving it changes nothing for them. */
async function countHaving(
  db: PeopleDb,
  { people, what }: { people: readonly Pick<TeamsPerson, "id">[]; what: GivenThing },
): Promise<number> {
  if (what.kind !== "training" && what.kind !== "situation") {
    return 0;
  }

  const works = await db.teamsWork.findMany({
    distinct: ["personId"],
    select: { personId: true },
    where: {
      kind: what.kind,
      ...(what.kind === "training"
        ? { trainingId: what.trainingId }
        : { doneOn: null, situationId: what.situationId }),
    },
  });

  const reached = new Set(people.map(({ id }) => id));
  return works.filter(({ personId }) => reached.has(personId)).length;
}

async function readChannels(db: PeopleDb, what: GivenThing) {
  if (what.kind === "situation") {
    const situation = await db.teamsSituation.findFirst({ where: { id: what.situationId } });
    return situation?.channels ?? null;
  }

  if (what.kind === "training") {
    const training = await db.teamsTraining.findFirst({
      include: { situation: { select: { channels: true } } },
      where: { id: what.trainingId },
    });

    return training?.situation?.channels ?? null;
  }

  return null;
}

function pickChannel({ isByChat, isByPhone }: { isByChat: boolean; isByPhone: boolean }) {
  if (isByPhone) {
    return "phone" as const;
  }

  return isByChat ? ("chat" as const) : null;
}

/** What giving this to them does, said before anybody presses: how many, in which languages and with what AI. */
export const previewGiving = defineTeamsRead({
  input: z.strictObject({ to: givenToSchema, what: givenThingSchema }),
  name: "previewGiving",
  needs: "leads",
  output: z.object({
    /** What its bill is in, or will be. */
    currency: z.string(),
    /** Every language they read, with what's ready. Empty when what's given has no language. */
    languages: z.array(languageSchema),
    /** Who gets something new. */
    people: z.int(),
    /** How they'd practice, when it has a conversation and the company left it on. */
    practice: z.enum(["chat", "phone"]).nullable(),
    /** Who did it or has it. */
    whoHaveIt: z.int(),
  }),
  reach: "people",
  run: async ({ actor, db }, { to, what }) => {
    await checkTargets({ actor, db }, to);

    const [people, company, editions, channels] = await Promise.all([
      db.teamsPerson.findMany({ select: { id: true, language: true }, where: reachedWhere(to) }),
      db.teamsCompany.findFirstOrThrow({
        select: { callsOn: true, chatsOn: true, country: true, currency: true, languages: true },
      }),
      what.kind === "training"
        ? db.teamsEdition.findMany({ where: { trainingId: what.trainingId } })
        : [],
      readChannels(db, what),
    ]);

    if (what.kind === "training" && !(await isTheirs(db, what.trainingId))) {
      return notThere();
    }

    const main = company.languages[0] ?? "en";
    const readers = Map.groupBy(people, ({ language }) => language ?? main);

    const ready = new Set(
      editions.filter(({ readyAt }) => readyAt).map(({ language }) => language),
    );

    const isByPhone = company.callsOn && channels?.includes("phone") === true;
    const isByChat = company.chatsOn && channels !== null;
    const having = await countHaving(db, { people, what });

    return {
      currency: company.currency ?? getBillCurrency(company.country),
      languages:
        editions.length === 0
          ? []
          : [...readers]
              .map(([language, them]) => ({
                isReady: ready.has(language),
                language,
                people: them.length,
              }))
              .toSorted((a, b) => b.people - a.people || a.language.localeCompare(b.language)),
      people: people.length - having,
      practice: pickChannel({ isByChat, isByPhone }),
      whoHaveIt: having,
    };
  },
  tool: false,
});

async function isTheirs(db: PeopleDb, trainingId: string): Promise<boolean> {
  return (await db.teamsTraining.count({ where: { id: trainingId } })) > 0;
}

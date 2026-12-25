import "server-only";
import { foundRow, matching, sql, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getFullName } from "../day/shown-name";
import { getSchoolLanguage, pickLanguage } from "../messages/read-message";
import { listWholePerson } from "../people/person-ids";
import { toJson } from "../work/to-json";
import { isAiToolOn } from "./ai-tools";
import { AI_CONSENT } from "./may-use-ai";

const noSchema = z.object({
  adultId: z.string(),
  at: z.iso.datetime(),
  name: z.string(),
  /** Said on their own page, or at the counter and written down by the office. */
  via: z.enum(["family", "office"]),
});

type No = z.output<typeof noSchema>;

/** `SchoolConsent.proof` of a word on AI: each adult who says no. Each takes back their own and nobody else's. */
const proofSchema = z.object({ noes: z.array(noSchema) });

const aboutChild = z.strictObject({ personId: uuidSchema() });
const target = ({ personId }: { personId: string }) => ({ person: personId });

/** The noes that stand for this child, the ones on a record since joined to theirs too, as the gate counts them. */
async function readRecords(db: SchoolsDb, personId: string) {
  const consents = await db.query.schoolConsents.findMany({
    orderBy: { answeredAt: "asc" },
    where: {
      answer: false,
      personId: { in: await listWholePerson(db, personId) },
      purpose: AI_CONSENT,
      withdrawnAt: { isNull: true },
    },
  });

  const records = consents.map((consent) => ({
    noes: proofSchema.parse(consent.proof).noes,
    personId: consent.personId,
  }));

  // An adult's own two records may have been joined since as well.
  const joined = await db.query.schoolPeople.findMany({
    columns: { id: true, mergedIntoId: true },
    where: {
      id: { in: records.flatMap(({ noes }) => noes.map(({ adultId }) => adultId)) },
      mergedIntoId: { isNotNull: true },
    },
  });

  const idNow = new Map(joined.map(({ id, mergedIntoId }) => [id, mergedIntoId ?? id]));

  return records.map(({ noes, personId: recordOf }) => ({
    noes: noes.map((no) => ({ ...no, adultId: idNow.get(no.adultId) ?? no.adultId })),
    personId: recordOf,
  }));
}

async function readNoes(db: SchoolsDb, personId: string): Promise<No[]> {
  const records = await readRecords(db, personId);
  const noes = records.flatMap((record) => record.noes);
  return [...new Map(noes.map((no) => [no.adultId, no])).values()];
}

async function saveNoes(
  db: SchoolsDb,
  { noes, now, personId }: { noes: No[]; now: Date; personId: string },
): Promise<void> {
  const [first] = noes;

  if (!first) {
    foundRow(
      await db
        .update(tables.schoolConsents)
        .set({ withdrawnAt: now })
        .where(matching.schoolConsents({ personId, purpose: AI_CONSENT }))
        .returning({ id: tables.schoolConsents.id }),
    );

    return;
  }

  const said = {
    answer: false,
    answeredAt: new Date(first.at),
    answeredBy: first.name,
    answeredById: first.adultId,
    proof: toJson({ noes }),
    withdrawnAt: null,
  };

  await db
    .insert(tables.schoolConsents)
    .values({ ...said, personId, purpose: AI_CONSENT })
    .onConflictDoUpdate({
      set: said,
      target: [tables.schoolConsents.personId, tables.schoolConsents.purpose],
    });
}

type Word = { answer: "no" | "yes"; name: string };

/** One adult's word, and no other's. The child is held until it's saved, so two said at once are both kept. */
async function changeNo(
  db: SchoolsDb,
  {
    adultId,
    mayUse,
    name,
    now,
    personId,
    via,
  }: { mayUse: boolean; now: Date; personId: string } & Omit<No, "at">,
): Promise<{ after: Word; before: Word }> {
  const ids = await listWholePerson(db, personId);

  await db.execute(
    sql`SELECT id FROM school_people WHERE id = ANY (${sql.param(ids)}::uuid[]) ORDER BY id FOR UPDATE`,
  );

  const records = await readRecords(db, personId);
  const theirs = records.filter(({ noes }) => noes.some((no) => no.adultId === adultId));

  if (mayUse) {
    for (const { noes, personId: recordOf } of theirs) {
      const others = noes.filter((no) => no.adultId !== adultId);
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await saveNoes(db, { noes: others, now, personId: recordOf });
    }
  } else if (theirs.length === 0) {
    const own = records.find((record) => record.personId === personId)?.noes ?? [];
    const no: No = { adultId, at: now.toISOString(), name, via };
    await saveNoes(db, { noes: [...own, no], now, personId });
  }

  return {
    after: { answer: mayUse ? "yes" : "no", name },
    before: { answer: theirs.length > 0 ? "no" : "yes", name },
  };
}

/** What a family sees of its own word: theirs, and whether another adult's no stands. Never whose. */
export const seeAiChoice = defineSchoolRead({
  area: "people",
  audiences: ["family"],
  input: aboutChild,
  isOnPhone: true,
  name: "seeAiChoice",
  output: z.object({
    isMine: z.boolean(),
    isOther: z.boolean(),
    /** The school's messages about this child reach this adult translated, which a no ends too. */
    isTranslated: z.boolean(),
  }),
  run: async ({ actor, db, school }, { personId }) => {
    const noes = await readNoes(db, personId);

    const me = foundRow(
      await db.query.schoolPeople.findFirst({
        where: { id: actor.personId },
        with: { contacts: { columns: { language: true } } },
      }),
    );

    const reads = pickLanguage({ contacts: me.contacts, person: me, school });

    return {
      isMine: noes.some(({ adultId }) => adultId === actor.personId),
      isOther: noes.some(({ adultId }) => adultId !== actor.personId),
      isTranslated: reads !== getSchoolLanguage(school) && isAiToolOn(school.settings, "messages"),
    };
  },
  target,
});

/** An adult's own no to AI for their child, or taking it back. It counts from the next thing a model is asked. */
export const sayAiChoice = defineSchoolChange({
  alsoChanges: ["contacts", "learning", "messages"],
  area: "people",
  audiences: ["family"],
  input: aboutChild.extend({ mayUse: z.boolean() }),
  isOnPhone: true,
  name: "sayAiChoice",
  output: z.object({}),
  run: async ({ actor, db, now }, { mayUse, personId }) => {
    const adultId = actor.personId;
    const me = foundRow(await db.query.schoolPeople.findFirst({ where: { id: adultId } }));
    const name = getFullName(me);

    const said = { adultId, mayUse, name, now, personId, via: "family" as const };

    return { ...(await changeNo(db, said)), output: {} };
  },
  target,
});

/** Every no for one child, and which adults could have said one at the counter. */
export const seeAiNoes = defineSchoolRead({
  area: "contacts",
  forChangers: true,
  input: aboutChild,
  name: "seeAiNoes",
  output: z.object({
    adults: z.array(z.object({ id: z.string(), name: z.string() })),
    noes: z.array(z.object({ adultId: z.string(), at: z.iso.datetime(), name: z.string() })),
  }),
  run: async ({ db }, { personId }) => {
    const noes = await readNoes(db, personId);

    const guardians = await db.query.guardians.findMany({
      orderBy: { createdAt: "asc" },
      where: { childId: { in: await listWholePerson(db, personId) }, maySee: true },
      with: { adult: true },
    });

    return {
      adults: guardians
        .filter(({ adultId }) => noes.every((no) => no.adultId !== adultId))
        .map(({ adult }) => ({ id: adult.id, name: getFullName(adult) })),
      noes: noes.map(({ adultId, at, name }) => ({ adultId, at, name })),
    };
  },
  target,
});

/** What an adult said at the counter, written down by the office, which may also take anybody's back. */
export const recordAiChoice = defineSchoolChange({
  alsoChanges: ["learning", "messages", "people"],
  area: "contacts",
  input: aboutChild.extend({ adultId: uuidSchema(), mayUse: z.boolean() }),
  name: "recordAiChoice",
  output: z.object({}),
  run: async ({ db, now }, { adultId, mayUse, personId }) => {
    const guardian = await db.query.guardians.findFirst({
      where: { adultId, childId: { in: await listWholePerson(db, personId) }, maySee: true },
      with: { adult: true },
    });

    const noes = await readNoes(db, personId);
    const known = noes.find((no) => no.adultId === adultId);
    const name = guardian ? getFullName(guardian.adult) : known?.name;

    // A no stands when its adult may no longer see the child, until the office takes it back.
    if (!name || (!mayUse && !guardian)) {
      return refuse("notTheirAdult");
    }

    const said = { adultId, mayUse, name, now, personId, via: "office" as const };

    return { ...(await changeNo(db, said)), output: {} };
  },
  target,
});

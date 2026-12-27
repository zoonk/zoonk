import "server-only";
import { eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { changeSchool, mayChangeSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { digestSecret } from "../access/seal";
import { type CodeFor, sendCode, sixDigitsSchema, tryCode } from "../access/sent-code";
import { workInSchool } from "../access/work-in-school";
import { type TakenWork, finishSchoolWork, oweSchoolWork } from "../due/school-due";
import { startSendingMessages } from "../due/start-due-work";
import { readEmails, readPhones } from "../imports/read-contacts";
import { isSame } from "../keys/derive-key";
import { openChannels } from "../messages/channels/open-channels";
import { fillWords, getFamilyWords } from "../messages/family-words/family-words";
import { type ReachableContact, listWaysToReach } from "../messages/plan-delivery";
import { getSchoolLanguage, pickLanguage } from "../messages/read-message";
import { isChildsEmail } from "../people/student-emails";
import { defineSchoolTask, toTaskAnswer } from "../phone/define-school-task";
import { hideAddress, sendFamilyCode, writeToContact } from "./family-code";

export const CONTACT_WORK = "tellNewContact";

const MAX_ADDRESS = 200;
/** Then our team hears instead: the change stays, and nobody waits on a phone that never answers. */
const MOST_TRIES = 5;
const aboutChild = z.strictObject({ personId: uuidSchema() });
const target = ({ personId }: { personId: string }) => ({ person: personId });

/** Only our own check of the code makes one, so no phone is written that nobody proved. */
function signProven({ address, personId }: { address: string; personId: string }): string {
  return digestSecret(`proven-contact:${personId}:${address}`);
}

/** Held until the change is saved, so two at once can't each count on the other's phone. */
async function holdContacts(db: SchoolsDb, personId: string) {
  await db.execute(sql`SELECT id FROM school_people WHERE id = ${personId}::uuid FOR UPDATE`);

  const { contacts, ...person } = foundRow(
    await db.query.schoolPeople.findFirst({ where: { id: personId }, with: { contacts: true } }),
  );

  return { contacts, person };
}

function listReachable<Reached extends ReachableContact>(contacts: readonly Reached[]) {
  return listWaysToReach({ channels: new Set(openChannels().keys()), contacts });
}

/**
 * Who hears of a new phone. Also where messages are off: whoever took over somebody's page would turn them off
 * first, and this one is about the person's own way in.
 */
function listEarlier<Reached extends ReachableContact>({
  addedId,
  contacts,
}: {
  addedId: string;
  contacts: readonly Reached[];
}) {
  return listReachable(
    contacts.flatMap((contact) =>
      contact.id === addedId ? [] : [{ ...contact, stoppedAt: null }],
    ),
  );
}

/** Whether one of these is new and the others still have to hear about it. */
async function isSomeoneUnheard(
  db: SchoolsDb,
  contacts: readonly { id: string }[],
): Promise<boolean> {
  const rowId = { in: contacts.map(({ id }) => id) };

  return (
    (await db.$count(tables.schoolDues, matching.schoolDues({ kind: CONTACT_WORK, rowId }))) > 0
  );
}

/**
 * A phone or address this adult proved is theirs. The ones they had stay, so somebody else's phone never
 * quietly takes their place, and each of them hears of it.
 */
export const addOwnContact = defineSchoolChange({
  alsoChanges: ["contacts", "messages"],
  area: "people",
  audiences: ["family"],
  input: aboutChild.extend({
    address: z.string().trim().min(1).max(MAX_ADDRESS),
    /** Null only asks whether they could. */
    proof: z.string().nullable(),
  }),
  name: "addOwnContact",
  output: z.object({ contactId: z.string() }),
  run: async ({ actor, db, now, school }, { address, personId, proof }) => {
    const found = readAddress(address, school.place);

    if (!found || !proof || !isSame(signProven({ address: found.address, personId }), proof)) {
      return refuse("notProven");
    }

    // Their child reads that inbox, and would open this page with it.
    if (await isChildsEmail(db, { address: found.address, adultId: actor.personId })) {
      return refuse("studentEmail");
    }

    const { contacts, person: me } = await holdContacts(db, actor.personId);

    // One at a time, so each of theirs hears about each new one.
    if (await isSomeoneUnheard(db, contacts)) {
      return refuse("tellingThem");
    }

    const key = { ...found, personId: actor.personId };
    const language = pickLanguage({ contacts, person: me, school });

    await db
      .insert(tables.contacts)
      .values({ ...key, language })
      .onConflictDoNothing();

    const { id } = foundRow(
      await db
        .update(tables.contacts)
        .set({ returnedAt: null, stoppedAt: null, verifiedAt: now })
        .where(matching.contacts(key))
        .returning(),
    );

    // Owed with the change, so a phone is never added without the earlier ones hearing.
    if (listEarlier({ addedId: id, contacts }).length > 0) {
      await oweSchoolWork(db, { dueAt: now, kind: CONTACT_WORK, rowId: id });
    }

    return {
      after: { address: found.address, channel: found.channel },
      before: null,
      output: { contactId: id },
    };
  },
  starts: () => startSendingMessages(),
  target,
});

/**
 * Takes one of their own out. Never the last that works: a school that can't reach them can't ask. And never
 * while it still has to hear of a new one, or whoever took over somebody's page would add theirs and silence the
 * real one at once.
 */
export const removeOwnContact = defineSchoolChange({
  alsoChanges: ["contacts", "messages"],
  area: "people",
  audiences: ["family"],
  input: aboutChild.extend({ contactId: uuidSchema() }),
  isOnPhone: true,
  name: "removeOwnContact",
  output: z.object({}),
  run: async ({ actor, db }, { contactId }) => {
    const { contacts: own } = await holdContacts(db, actor.personId);
    const gone = own.find(({ id }) => id === contactId);

    if (!gone) {
      return refuse("notFound");
    }

    const rest = own.filter(({ id }) => id !== contactId);

    // One that stopped working may go, and the one that still does stays until another does.
    if (
      rest.length === 0 ||
      (listReachable([gone]).length > 0 && listReachable(rest).length === 0)
    ) {
      return refuse("lastOne");
    }

    if (await isSomeoneUnheard(db, own)) {
      return refuse("tellingThem");
    }

    foundRow(
      await db
        .delete(tables.contacts)
        .where(eq(tables.contacts.id, contactId))
        .returning({ id: tables.contacts.id }),
    );

    return {
      after: { address: null },
      before: { address: gone.address, channel: gone.channel },
      output: {},
    };
  },
  target,
});

function readAddress(text: string, place: string) {
  const [found] = [...readEmails(text), ...readPhones({ place, text }).contacts];
  return found ?? null;
}

type Asked = { address: string; personId: string };

const codeFor = ({ address, personId }: Asked): CodeFor => ({
  opens: `${personId}:${address}`,
  owner: personId,
  what: "new-contact",
});

type NewContactAnswer = SchoolAnswer<never> | { status: "cantReach" | "tooMany" | "unreadable" };

/** Sends a code to a new phone or address, to prove it's theirs. Nothing is saved yet. */
export async function askNewContact({
  address: typed,
  personId,
}: Asked): Promise<NewContactAnswer | { sentTo: string; status: "sent" }> {
  const allowed = await mayChangeSchool(addOwnContact, { address: typed, personId, proof: null });

  if (allowed.status !== "ready") {
    return allowed;
  }

  // The child's own, as the runner found it. One the page named could be anybody's.
  const known = await workInSchool(allowed.data.schoolId, async ({ school }) => ({
    contact: readAddress(typed, school.place),
    language: getSchoolLanguage(school),
    school: school.name,
  }));

  if (!known?.contact) {
    return { status: "unreadable" };
  }

  const { contact, language, school } = known;
  const { address, channel } = contact;

  // A code by text waits for the account that sends one. Until then a phone is the office's to write.
  if (channel === "call" || !openChannels().has(channel)) {
    return { status: "cantReach" };
  }

  const isSent = await sendCode(codeFor({ address, personId }), (code) =>
    sendFamilyCode({ code, contact: { address, channel }, language, school }),
  );

  return isSent ? { sentTo: hideAddress(address), status: "sent" } : { status: "tooMany" };
}

/** The right code writes the new one. Every phone and address they had hears of it right after. */
export async function passNewContact({
  address: typed,
  code,
  personId,
}: Asked & { code: string }): Promise<
  SchoolAnswer<{ contactId: string }> | { status: "gone" | "unreadable" | "wrong" }
> {
  const allowed = await mayChangeSchool(addOwnContact, { address: typed, personId, proof: null });

  if (allowed.status !== "ready") {
    return { status: "notFound" };
  }

  const contact = await workInSchool(allowed.data.schoolId, async ({ school }) =>
    readAddress(typed, school.place),
  );

  if (!contact) {
    return { status: "unreadable" };
  }

  const { address } = contact;
  const tried = await tryCode(codeFor({ address, personId }), code);

  if (tried !== "right") {
    return { status: tried };
  }

  return changeSchool(addOwnContact, {
    address,
    personId,
    proof: signProven({ address, personId }),
  });
}

/**
 * Tells every phone and address somebody had that there's a new one, so a stolen session shows. Nothing of
 * theirs can be added or taken out before it did. When one didn't go, all are told again: hearing twice is
 * better than never.
 */
export async function tellNewContact({
  rowId,
  schoolId,
  tries,
}: Pick<TakenWork, "rowId" | "schoolId" | "tries">): Promise<void> {
  const known = await workInSchool(schoolId, async ({ db, school }) => {
    const added = await db.query.contacts.findFirst({
      where: { id: rowId },
      with: { person: { with: { contacts: true } } },
    });

    return (
      added && {
        address: added.address,
        earlier: listEarlier({ addedId: rowId, contacts: added.person.contacts }),
        language: pickLanguage({ contacts: added.person.contacts, person: added.person, school }),
        school: school.name,
      }
    );
  });

  if (known) {
    const { address, earlier, ...to } = known;

    const title = fillWords(getFamilyWords(to.language).newContact, {
      address: hideAddress(address),
    });

    const told = await Promise.all(
      earlier.map((contact) =>
        safeAsync(() => writeToContact({ ...to, contact, title, words: "" })),
      ),
    );

    const [error] = told.flatMap((one) => one.error ?? []);

    if (error && tries <= MOST_TRIES) {
      throw error;
    }

    if (error) {
      reportFailure("Somebody's earlier phone never heard about a new one", { error });
    }
  }

  await workInSchool(schoolId, ({ db }) => finishSchoolWork(db, { kind: CONTACT_WORK, rowId }));
}

const typedSchema = aboutChild.extend({ address: z.string().trim().min(1).max(MAX_ADDRESS) });

export const askForNewContact = defineSchoolTask({
  input: typedSchema,
  name: "askForNewContact",
  output: z.object({ sentTo: z.string() }),
  run: async (asked) => {
    const answer = await askNewContact(asked);

    return answer.status === "sent"
      ? { data: { sentTo: answer.sentTo }, status: "ready" }
      : toTaskAnswer(answer);
  },
});

export const proveNewContact = defineSchoolTask({
  input: typedSchema.extend({ code: sixDigitsSchema }),
  name: "proveNewContact",
  output: addOwnContact.output,
  run: async (proof) => toTaskAnswer(await passNewContact(proof)),
});

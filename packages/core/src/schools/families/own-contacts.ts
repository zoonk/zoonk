import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { changeSchool, mayChangeSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { digestSecret } from "../access/seal";
import { type CodeFor, sendCode, tryCode } from "../access/sent-code";
import { workInSchool } from "../access/work-in-school";
import { readEmails, readPhones } from "../imports/read-contacts";
import { isSame } from "../keys/derive-key";
import { openChannels } from "../messages/channels/open-channels";
import { fillWords, getFamilyWords } from "../messages/family-words/family-words";
import { listWaysToReach } from "../messages/plan-delivery";
import { getSchoolLanguage, pickLanguage } from "../messages/read-message";
import { hideAddress, sendFamilyCode, writeToContact } from "./family-code";

const MAX_ADDRESS = 200;
const aboutChild = z.strictObject({ personId: uuidSchema() });
const target = ({ personId }: { personId: string }) => ({ person: personId });

/** Only our own check of the code makes one, so no phone is written that nobody proved. */
function signProven({ address, personId }: { address: string; personId: string }): string {
  return digestSecret(`proven-contact:${personId}:${address}`);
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

    const me = await db.schoolPerson.findUniqueOrThrow({
      include: { contacts: true },
      where: { id: actor.personId },
    });

    const key = { ...found, personId: actor.personId };
    const language = pickLanguage({ contacts: me.contacts, person: me, school });

    await db.contact.createMany({ data: { ...key, language }, skipDuplicates: true });

    const { id } = await db.contact.update({
      data: { returnedAt: null, stoppedAt: null, verifiedAt: now },
      where: { personChannelAddress: key },
    });

    return {
      after: { address: found.address, channel: found.channel },
      before: null,
      output: { contactId: id },
    };
  },
  target,
});

/** Takes one of their own out. Never the last that works: a school that can't reach them can't ask. */
export const removeOwnContact = defineSchoolChange({
  alsoChanges: ["contacts", "messages"],
  area: "people",
  audiences: ["family"],
  input: aboutChild.extend({ contactId: uuidSchema() }),
  name: "removeOwnContact",
  output: z.object({}),
  run: async ({ actor, db }, { contactId }) => {
    const own = await db.contact.findMany({ where: { personId: actor.personId } });
    const gone = own.find(({ id }) => id === contactId);

    const rest = own.filter(
      ({ id, returnedAt, stoppedAt }) => id !== contactId && !returnedAt && !stoppedAt,
    );

    if (!gone) {
      return refuse("notFound");
    }

    if (rest.length === 0) {
      return refuse("lastOne");
    }

    await db.contact.delete({ where: { id: contactId } });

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

type Asked = { address: string; personId: string; schoolId: string };

const codeFor = ({ address, personId }: Asked): CodeFor => ({
  opens: `${personId}:${address}`,
  owner: personId,
  what: "new-contact",
});

type NewContactAnswer = SchoolAnswer<unknown> | { status: "cantReach" | "tooMany" | "unreadable" };

/** Sends a code to a new phone or address, to prove it's theirs. Nothing is saved yet. */
export async function askNewContact({
  address: typed,
  personId,
  schoolId,
}: Asked): Promise<NewContactAnswer | { sentTo: string; status: "sent" }> {
  const allowed = await mayChangeSchool(addOwnContact, { address: typed, personId, proof: null });

  if (allowed.status !== "ready") {
    return allowed;
  }

  const known = await workInSchool(schoolId, async ({ school }) => ({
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

  const isSent = await sendCode(codeFor({ address, personId, schoolId }), (code) =>
    sendFamilyCode({ code, contact: { address, channel }, language, school }),
  );

  return isSent ? { sentTo: hideAddress(address), status: "sent" } : { status: "tooMany" };
}

/** The right code writes the new one, and tells every phone and address they had before. */
export async function passNewContact({
  address: typed,
  code,
  personId,
  schoolId,
}: Asked & { code: string }): Promise<
  SchoolAnswer<{ contactId: string }> | { status: "gone" | "tooMany" | "unreadable" | "wrong" }
> {
  const allowed = await mayChangeSchool(addOwnContact, { address: typed, personId, proof: null });

  if (allowed.status !== "ready") {
    return { status: "notFound" };
  }

  const contact = await workInSchool(schoolId, async ({ school }) =>
    readAddress(typed, school.place),
  );

  if (!contact) {
    return { status: "unreadable" };
  }

  const { address } = contact;
  const tried = await tryCode(codeFor({ address, personId, schoolId }), code);

  if (tried !== "right") {
    return { status: tried };
  }

  const added = await changeSchool(addOwnContact, {
    address,
    personId,
    proof: signProven({ address, personId }),
  });

  if (added.status === "ready") {
    await tellEarlierContacts({ address, contactId: added.data.contactId, schoolId });
  }

  return added;
}

/** Whoever holds the phone they had hears that there's another, so a stolen session shows. */
async function tellEarlierContacts({
  address,
  contactId,
  schoolId,
}: {
  address: string;
  contactId: string;
  schoolId: string;
}): Promise<void> {
  const known = await workInSchool(schoolId, async ({ db, school }) => {
    const { person } = await db.contact.findUniqueOrThrow({
      include: { person: { include: { contacts: true } } },
      where: { id: contactId },
    });

    const others = person.contacts.filter(({ id }) => id !== contactId);

    return {
      language: pickLanguage({ contacts: person.contacts, person, school }),
      school: school.name,
      ways: listWaysToReach({ channels: new Set(openChannels().keys()), contacts: others }),
    };
  });

  if (!known) {
    return;
  }

  const { language, school, ways } = known;
  const title = fillWords(getFamilyWords(language).newContact, { address: hideAddress(address) });

  for (const contact of ways) {
    // oxlint-disable-next-line no-await-in-loop -- One that fails doesn't keep the next from hearing.
    const { error } = await safeAsync(() =>
      writeToContact({ contact, language, school, title, words: "" }),
    );

    if (error) {
      reportFailure("Somebody's earlier phone didn't hear about a new one", { error });
    }
  }
}

import "server-only";
import { type TypedAddress, askAtDoor, returnToDoor, tryAtDoor } from "../access/address-door";
import { getMyAccount } from "../access/my-account";
import { findSchoolsWithAddress, listSchoolPlaces } from "../access/school-facts";
import { workInSchool } from "../access/work-in-school";
import { type ListContact } from "../imports/list-contract";
import { readEmails, readPhones } from "../imports/read-contacts";
import { openChannels } from "../messages/channels/open-channels";
import { isStillHere } from "../messages/may-answer";
import { listWaysToReach } from "../messages/plan-delivery";
import { pickLanguage } from "../messages/read-message";
import { isChildsEmail } from "../people/student-emails";
import { sendFamilyCode } from "./family-code";
import { type FamilyCodeAnswer, openFamilyPage } from "./open-family-page";

const DOOR = "family-door";

/**
 * An email, or the phone it is in each country that has a school: "11 98765-4321" says none. Only the country's
 * own way of writing one counts, so there's seldom a second.
 */
async function readTyped(typed: string): Promise<ListContact[]> {
  const [email] = readEmails(typed);

  if (email) {
    return [email];
  }

  const places = await listSchoolPlaces();

  const phones = ["", ...places].flatMap((place) =>
    readPhones({ place, text: typed }).contacts.slice(0, 1),
  );

  return [...new Map(phones.map((phone) => [phone.address, phone])).values()];
}

/** Everyone this address reaches who may see a child that's still at the school, in every school that has it. */
async function listPeopleAt(address: string) {
  const schoolIds = await findSchoolsWithAddress(address);
  const channels = new Set(openChannels().keys());
  const now = new Date();

  const found = await Promise.all(
    schoolIds.map((schoolId) =>
      workInSchool(schoolId, async ({ db, school }) => {
        const contacts = await db.query.contacts.findMany({
          orderBy: { createdAt: "asc" },
          where: { address, person: { mergedIntoId: { isNull: true } } },
          with: {
            person: { with: { children: { columns: { childId: true }, where: { maySee: true } } } },
          },
        });

        const byPerson = Map.groupBy(
          listWaysToReach({ channels, contacts }),
          ({ personId }) => personId,
        );

        const people = [];

        for (const [contact] of byPerson.values()) {
          const childIds = contact?.person.children.map(({ childId }) => childId) ?? [];

          const isTheirs =
            contact &&
            // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
            (await isStillHere({ childIds, db, now, school })) &&
            // oxlint-disable-next-line no-await-in-loop -- The same connection.
            !(await isChildsEmail(db, { address, adultId: contact.personId }));

          if (contact && isTheirs) {
            const { person } = contact;
            const language = pickLanguage({ contacts: [contact], person, school });
            people.push({ contact, language, school: school.name, schoolId });
          }
        }

        return people;
      }),
    ),
  );

  return found.flatMap((people) => people ?? []);
}

/** One code to one phone, whichever schools it opens. */
async function sendToWhoeverHasIt({ address, code }: { address: string; code: string }) {
  const people = await listPeopleAt(address);

  const [way] = listWaysToReach({
    channels: new Set(openChannels().keys()),
    contacts: people.map(({ contact }) => contact),
  });

  const first = people.find(({ contact }) => contact.id === way?.id);

  if (first) {
    const school = [...new Set(people.map((person) => person.school))].join(" · ");
    await sendFamilyCode({ ...first, code, school });
  }
}

/** Whether a code can go to a phone today. Until a text or WhatsApp account exists, only an email is asked for. */
export function takesPhones(): boolean {
  const channels = openChannels();
  return channels.has("text") || channels.has("whatsapp");
}

export type AskedAtDoor = { status: "cantReach" | "sent" | "tooMany" | "unreadable" };

/** For a family with no message at hand, by the phone or email their school has. */
export async function askAtFamilyDoor({
  address: typed,
  attemptId,
}: TypedAddress): Promise<AskedAtDoor> {
  const read = await readTyped(typed);

  if (read.length === 0) {
    return { status: "unreadable" };
  }

  // Which school has it is never said, so this is about any phone: none gets a code until an account sends them.
  const reachable = read.filter(({ channel }) =>
    channel === "text" ? takesPhones() : channel === "email" && openChannels().has("email"),
  );

  if (reachable.length === 0) {
    return { status: "cantReach" };
  }

  return askAtDoor({
    addresses: reachable.map(({ address }) => address),
    attemptId,
    door: DOOR,
    send: sendToWhoeverHasIt,
  });
}

/** The right code opens the page of everyone this address is at its schools, with every child they may see. */
export async function passFamilyDoor({
  address: typed,
  attemptId,
  code,
  joinsAccount,
}: TypedAddress & {
  code: string;
  /** They said the account signed in here is theirs. */
  joinsAccount: boolean;
}): Promise<FamilyCodeAnswer> {
  const adult = joinsAccount ? null : await getMyAccount();

  if (adult) {
    return { name: adult.name, status: "adultSignedIn" };
  }

  const read = await readTyped(typed);

  const tried = await tryAtDoor({
    addresses: read.map(({ address }) => address),
    attemptId,
    code,
    door: DOOR,
  });

  if (tried.status !== "right") {
    return tried;
  }

  const { address } = tried;
  const people = await listPeopleAt(address);

  const opened = await openFamilyPage({
    joinsAccount,
    proven: people.map(({ contact, schoolId }) => ({
      contactId: contact.id,
      personId: contact.personId,
      schoolId,
    })),
  });

  if (opened.status === "otherPerson") {
    await returnToDoor({ address, attemptId, code, door: DOOR });
  }

  // Only a guess at an address nobody has comes here, and it hears what any other late code does.
  return opened.status === "notFound" ? { status: "gone" } : opened;
}

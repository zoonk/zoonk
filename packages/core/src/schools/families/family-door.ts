import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { after } from "next/server";
import { getMyAccount } from "../access/my-account";
import { findSchoolsWithAddress, listSchoolPlaces } from "../access/school-facts";
import { digestSecret } from "../access/seal";
import { type CodeFor, returnCode, sendCode, tryCode } from "../access/sent-code";
import { workInSchool } from "../access/work-in-school";
import { type ListContact } from "../imports/list-contract";
import { readEmails, readPhones } from "../imports/read-contacts";
import { openChannels } from "../messages/channels/open-channels";
import { isStillHere } from "../messages/may-answer";
import { listWaysToReach } from "../messages/plan-delivery";
import { pickLanguage } from "../messages/read-message";
import { sendFamilyCode } from "./family-code";
import { type FamilyCodeAnswer, openFamilyPage } from "./open-family-page";

/**
 * A family with no message at hand types the phone or email their school has. Nobody may learn from this which
 * addresses a school has, so what's answered is worked out before anything is looked up: every address gets a code
 * of its own to guess at, the same count of tries, and the same words. Whose it is is read after the answer left.
 */
type Typed = {
  address: string;
  /** One for each time somebody starts, so whoever else types this address never uses up their code. */
  attemptId: string;
};

const codeFor = ({ address, attemptId }: Typed): CodeFor => ({
  opens: attemptId,
  owner: digestSecret(`family-door:${address}`),
  what: "family-door",
});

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
        const contacts = await db.contact.findMany({
          include: {
            person: {
              include: { children: { select: { childId: true }, where: { maySee: true } } },
            },
          },
          orderBy: { createdAt: "asc" },
          where: { address, person: { mergedIntoId: null } },
        });

        const byPerson = Map.groupBy(
          listWaysToReach({ channels, contacts }),
          ({ personId }) => personId,
        );

        const people = [];

        for (const [contact] of byPerson.values()) {
          const childIds = contact?.person.children.map(({ childId }) => childId) ?? [];

          // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
          if (contact && (await isStillHere({ childIds, db, now, school }))) {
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

/** `sent` says only that whoever has this address at a school gets a code. */
export async function askAtFamilyDoor({ address: typed, attemptId }: Typed): Promise<AskedAtDoor> {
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

  const asked = await Promise.all(
    reachable.map(({ address }) =>
      sendCode(codeFor({ address, attemptId }), async (code) => {
        after(async () => {
          const { error } = await safeAsync(() => sendToWhoeverHasIt({ address, code }));

          if (error) {
            reportFailure("A family's code never left", { error, key: "familyDoor" });
          }
        });
      }),
    ),
  );

  return { status: asked.includes(true) ? "sent" : "tooMany" };
}

/** The right code opens the page of everyone this address is at its schools, with every child they may see. */
export async function passFamilyDoor({
  address: typed,
  attemptId,
  code,
  joinsAccount,
}: Typed & {
  code: string;
  /** They said the account signed in here is theirs. */
  joinsAccount: boolean;
}): Promise<FamilyCodeAnswer> {
  const adult = joinsAccount ? null : await getMyAccount();

  if (adult) {
    return { name: adult.name, status: "adultSignedIn" };
  }

  const read = await readTyped(typed);

  const tried = await Promise.all(
    read.map(async ({ address }) => ({
      address,
      status: await tryCode(codeFor({ address, attemptId }), code),
    })),
  );

  const right = tried.find(({ status }) => status === "right");

  if (!right) {
    return { status: tried.some(({ status }) => status === "wrong") ? "wrong" : "gone" };
  }

  const people = await listPeopleAt(right.address);

  const opened = await openFamilyPage({
    joinsAccount,
    proven: people.map(({ contact, schoolId }) => ({
      contactId: contact.id,
      personId: contact.personId,
      schoolId,
    })),
  });

  if (opened.status === "otherPerson") {
    await returnCode(codeFor({ address: right.address, attemptId }), code);
  }

  // Only a guess at an address nobody has comes here, and it hears what any other late code does.
  return opened.status === "notFound" ? { status: "gone" } : opened;
}

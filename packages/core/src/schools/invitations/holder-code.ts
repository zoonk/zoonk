import "server-only";
import { type Contact } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { type CodeFor, sendCode, tryCode } from "../access/sent-code";
import { workInSchool } from "../access/work-in-school";
import { hideAddress, sendFamilyCode } from "../families/family-code";
import { openChannels } from "../messages/channels/open-channels";
import { listWaysToReach } from "../messages/plan-delivery";
import { pickLanguage } from "../messages/read-message";

type Invited = {
  /** Where the code went when the invitation was made, if it needed one. */
  holderId: string | null;
  personId: string;
  schoolId: string;
};

const codeFor = ({ contactId, keyId }: { contactId: string; keyId: string }): CodeFor => ({
  opens: keyId,
  owner: contactId,
  what: "family-code",
});

export type HolderAnswer =
  | { sentTo: string; status: "codeNeeded" }
  | { status: "codeGone" }
  | { status: "codeWrong" }
  | { status: "notNeeded" }
  | { status: "proven" }
  | { status: "tooMany" };

/** By person, every way a code can reach them now. */
export async function listCodeWays(
  db: SchoolsDb,
  personIds: readonly string[],
): Promise<Map<string, Contact[]>> {
  const contacts = await db.query.contacts.findMany({
    orderBy: { createdAt: "asc" },
    where: { personId: { in: [...personIds] } },
  });

  const people = Map.groupBy(contacts, ({ personId }) => personId);
  return new Map([...people].map(([id, own]) => [id, listWays(own)]));
}

function listWays(contacts: readonly Contact[]): Contact[] {
  return listWaysToReach({ channels: new Set(openChannels().keys()), contacts });
}

/**
 * Where a code for whoever a letter is for goes: the phone or address it was made with, and for one that was made
 * with none, one the school has got since. Null when it opens no child, or nothing reaches them.
 */
export function findHolder({ holderId, personId, schoolId }: Invited) {
  return workInSchool(schoolId, async ({ db, school }) => {
    const person = await db.query.schoolPeople.findFirst({
      where: { id: personId },
      with: {
        children: { columns: { id: true }, where: { maySee: true } },
        contacts: { orderBy: { createdAt: "asc" } },
      },
    });

    const ways = person ? listWays(person.contacts) : [];
    const first = person?.children.length ? ways[0] : null;
    const contact = holderId ? ways.find(({ id }) => id === holderId) : first;

    return person && contact
      ? {
          contact,
          language: pickLanguage({ contacts: [contact], person, school }),
          school: school.name,
        }
      : null;
  });
}

const ANSWERS = {
  gone: { status: "codeGone" },
  right: { status: "proven" },
  wrong: { status: "codeWrong" },
} as const;

/**
 * A letter goes home in a child's bag, and an adult who may not see the child may be the one who opens it. So
 * one that opens a child also asks for a code, sent to the phone or address the school has for whoever it's
 * for. With none we can reach, the letter is all there is, and the office hands the risky ones over itself. One
 * made with a code never opens without it: when that phone or address stops, the letter is over.
 */
export async function checkHolder({
  code,
  keyId,
  ...invited
}: Invited & {
  code: string | null;
  /** The letter's own, so another one's code never opens it. */
  keyId: string;
}): Promise<HolderAnswer> {
  const known = await findHolder(invited);

  if (!known) {
    // Made with a code, and what it went to stopped since it was opened.
    return { status: invited.holderId ? "codeGone" : "notNeeded" };
  }

  const { contact } = known;
  const asked = codeFor({ contactId: contact.id, keyId });

  if (code === null) {
    const isSent = await sendCode(asked, (made) => sendFamilyCode({ code: made, ...known }));

    return isSent
      ? { sentTo: hideAddress(contact.address), status: "codeNeeded" }
      : { status: "tooMany" };
  }

  return ANSWERS[await tryCode(asked, code)];
}

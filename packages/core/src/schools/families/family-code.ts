import "server-only";
import { type Contact } from "@zoonk/db";
import { SCHOOLS_URL } from "@zoonk/utils/url";
import { getSession } from "../../users/get-session";
import { type CodeFor, sendCode, tryCode } from "../access/sent-code";
import { workInSchool } from "../access/work-in-school";
import { joinProvenPerson } from "../invitations/join-person";
import { openChannels } from "../messages/channels/open-channels";
import { readTries } from "../messages/delivery-tries";
import { getFamilyWords } from "../messages/family-words/family-words";
import { listWaysToReach } from "../messages/plan-delivery";
import { pickLanguage } from "../messages/read-message";
import { readDeliveryLink } from "../sessions/delivery-link";
import { type StartedSchoolSession, startFamilySession } from "../sessions/start-school-session";

const LAST_DIGITS = 2;

/** Only enough to know which phone or inbox to look at, since whoever holds a link asks. */
export function hideAddress(address: string): string {
  const [name = "", domain] = address.split("@");
  return domain ? `${name.slice(0, 1)}•••@${domain}` : `•••• ${address.slice(-LAST_DIGITS)}`;
}

type Known = {
  contact: Contact;
  deliveryId: string;
  language: string;
  personId: string;
  school: string;
  schoolId: string;
};

/**
 * Whose link it is and where to reach them: the way that message went, or another that still works. An old link
 * still says so, which is how a family gets back in a year later. Null for one nobody signed, whose person has no
 * child left here to see, or that went to an address the school took out: it may never have been theirs.
 */
async function findLinkContact(link: string): Promise<Known | null> {
  const opened = readDeliveryLink(link, new Date());

  if (!opened) {
    return null;
  }

  const { deliveryId, schoolId, way } = opened;

  return workInSchool(schoolId, async ({ db, school }) => {
    const delivery = await db.messageDelivery.findUnique({
      include: { person: { include: { contacts: { orderBy: { createdAt: "asc" } } } } },
      where: { id: deliveryId },
    });

    const adultId = delivery?.person.mergedIntoId ?? delivery?.personId;
    const children = adultId ? await db.guardian.count({ where: { adultId, maySee: true } }) : 0;

    if (!delivery || !adultId || children === 0) {
      return null;
    }

    const { contacts } = delivery.person;
    const ways = listWaysToReach({ channels: new Set(openChannels().keys()), contacts });
    const went = readTries(delivery.tries).at(way)?.contactId;

    const contact = contacts.some(({ id }) => id === went)
      ? (ways.find(({ id }) => id === went) ?? ways[0])
      : null;

    return contact
      ? {
          contact,
          deliveryId,
          language: pickLanguage({ contacts: [contact], person: delivery.person, school }),
          personId: adultId,
          school: school.name,
          schoolId,
        }
      : null;
  });
}

const codeFor = ({ contact, deliveryId }: Pick<Known, "contact" | "deliveryId">): CodeFor => ({
  opens: deliveryId,
  owner: contact.id,
  what: "family-code",
});

type ToContact = {
  contact: Pick<Contact, "address" | "channel">;
  language: string;
  school: string;
};

/** A few words of ours to one phone or address, about the person's own way in and never about a child. */
export async function writeToContact({
  contact,
  language,
  school,
  title,
  words,
}: ToContact & { title: string; words: string }): Promise<void> {
  const channel = contact.channel === "call" ? undefined : openChannels().get(contact.channel);
  const { open, stop } = getFamilyWords(language);

  const outcome = await channel?.send({
    action: open,
    address: contact.address,
    child: null,
    choices: [],
    language,
    reference: "",
    school,
    stop: { oneClickUrl: "", url: SCHOOLS_URL, words: stop },
    title,
    url: SCHOOLS_URL,
    words,
  });

  if (outcome?.result !== "sent") {
    throw new Error(`Words about someone's way in didn't go: ${outcome?.result ?? "no channel"}`);
  }
}

/** Six digits, in the reader's own language. Nothing in it opens anything by itself. */
export function sendFamilyCode({ code, ...to }: ToContact & { code: string }): Promise<void> {
  const { code: yours, codeEnds } = getFamilyWords(to.language);
  return writeToContact({ ...to, title: `${yours}: ${code}`, words: codeEnds });
}

/** Sends a code to the phone or address a link's message went to, and says which without giving it away. */
export async function askFamilyCode(
  link: string,
): Promise<{ sentTo: string; status: "sent" } | { status: "notFound" | "tooMany" }> {
  const known = await findLinkContact(link);

  if (!known) {
    return { status: "notFound" };
  }

  const isSent = await sendCode(codeFor(known), (code) => sendFamilyCode({ code, ...known }));

  return isSent
    ? { sentTo: hideAddress(known.contact.address), status: "sent" }
    : { status: "tooMany" };
}

export type FamilyCodeAnswer =
  | Extract<StartedSchoolSession, { status: "ready" }>
  /** Someone is signed in here, who says first whether the children go to that account. */
  | { name: string; status: "adultSignedIn" }
  | { status: "gone" | "joined" | "notFound" | "wrong" };

/** The right code opens the family's page on this device, for the children this contact's person may see. */
export async function passFamilyCode({
  code,
  joinsAccount,
  link,
}: {
  code: string;
  /** They said the account signed in here is theirs. */
  joinsAccount: boolean;
  link: string;
}): Promise<FamilyCodeAnswer> {
  const session = await getSession();

  // Asked before the code is used up: a school's computer may have a teacher signed in.
  if (session && !session.user.isAnonymous && !joinsAccount) {
    return { name: session.user.name || session.user.email, status: "adultSignedIn" };
  }

  const known = await findLinkContact(link);

  if (!known) {
    return { status: "notFound" };
  }

  const tried = await tryCode(codeFor(known), code);

  if (tried !== "right") {
    return { status: tried };
  }

  const { contact, personId, schoolId } = known;

  await workInSchool(schoolId, ({ db }) =>
    db.contact.update({ data: { verifiedAt: new Date() }, where: { id: contact.id } }),
  );

  // Someone signed in as a teacher elsewhere stays signed in, and finds their children beside their classes.
  if (joinsAccount && (await joinProvenPerson({ personId, schoolId }))) {
    return { status: "joined" };
  }

  const started = await startFamilySession({ contactId: contact.id, schoolId });
  return started.status === "ready" ? started : { status: "notFound" };
}

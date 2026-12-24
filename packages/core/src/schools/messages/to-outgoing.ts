import "server-only";
import { type MessageDeliveryGetPayload, type MessageDeliveryInclude } from "@zoonk/db";
import { isValidLocale } from "@zoonk/utils/locale";
import { API_URL, SCHOOLS_URL } from "@zoonk/utils/url";
import { WITH_MESSAGES } from "../absences/who-heard";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { makeDeliveryLink, makeStopLink } from "../sessions/delivery-link";
import { type OutgoingMessage } from "./channels/channel";
import { toReference } from "./delivery-reference";
import { type DeliveryTry, readTries } from "./delivery-tries";
import { getFamilyWords, joinNames } from "./family-words/family-words";
import { getPastDay, pickLanguage, readChildNames, readMessageFor } from "./read-message";

/** What it takes to send one person's copy. */
export const DELIVERY_PARTS = {
  message: { include: { absence: { include: WITH_MESSAGES } } },
  person: { include: { contacts: { orderBy: { createdAt: "asc" } } } },
} satisfies MessageDeliveryInclude;

export type DeliveryRow = MessageDeliveryGetPayload<{ include: typeof DELIVERY_PARTS }>;

/** Where a message opens, in its reader's language. */
export function getPageUrl({ language, link }: { language: string; link: string }): string {
  const path = isValidLocale(language) && language !== "en" ? `/${language}/m` : "/m";
  return `${SCHOOLS_URL}${path}#${link}`;
}

/** What this person gets: their own language, the children they may still hear about, and a link of their own. */
export async function toOutgoing({
  childIds,
  db,
  delivery,
  school,
  tried,
}: {
  childIds: string[];
  db: SchoolsDb;
  delivery: DeliveryRow;
  school: SchoolFacts;
  tried: DeliveryTry;
}): Promise<OutgoingMessage> {
  const { message, person } = delivery;

  const contacts = person.contacts.toSorted(
    (a, b) => Number(b.id === tried.contactId) - Number(a.id === tried.contactId),
  );

  const language = pickLanguage({ contacts, person, school });
  const { absence } = message;
  const past = getPastDay({ absence, now: tried.at, timeZone: school.timeZone });
  const composed = await readMessageFor({ childIds, db, language, message, past });
  const named = { deliveryId: delivery.id, now: tried.at, schoolId: school.id };
  // This try isn't on the copy that was read before it was written.
  const way = readTries(delivery.tries).length;
  const link = makeDeliveryLink({ ...named, way });
  const url = getPageUrl({ language, link });

  return {
    action: composed.action,
    child: joinNames(await readChildNames(db, childIds), language),
    choices:
      message.absenceId === null
        ? []
        : composed.choices.map(({ key, label }) => ({ label, payload: `${link}:${key}` })),
    language,
    reference: toReference({ deliveryId: delivery.id, schoolId: school.id, tryId: tried.id }),
    school: school.name,
    stop: {
      oneClickUrl: `${API_URL}/messages/stop?link=${makeStopLink({ ...named, way })}`,
      url,
      words: getFamilyWords(language).stop,
    },
    title: composed.title,
    url,
    words: composed.words,
  };
}

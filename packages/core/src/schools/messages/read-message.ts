import "server-only";
import { type Contact, type SchoolMessage, type SchoolPerson, asc, foundRow } from "@zoonk/db";
import { getIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { getFirstName, getFullName } from "../day/shown-name";
import { findLanguage } from "../people/read-language";
import { findPlace } from "../places/find-place";
import { type ComposedMessage, type PastDay, composeMessage } from "./compose-message";
import { type MessageAsks, readAsks, readTranslations } from "./message-asks";

/** The languages a school writes in when nobody said another. */
export function getSchoolLanguage({ place, settings }: SchoolFacts): string {
  return findPlace({ changes: settings.place, code: place }).languages[0] ?? "en";
}

/** What an adult reads: what they chose for the phone we write to, then what the school wrote that we know. */
export function pickLanguage({
  contacts,
  person,
  school,
}: {
  contacts: readonly Pick<Contact, "language">[];
  person: Pick<SchoolPerson, "languages">;
  school: SchoolFacts;
}): string {
  return (
    contacts.find(({ language }) => language)?.language ??
    findLanguage(person.languages) ??
    getSchoolLanguage(school)
  );
}

/** The same for somebody of the school, by their id. */
export async function readLanguageOf(
  db: SchoolsDb,
  { personId, school }: { personId: string; school: SchoolFacts },
): Promise<string> {
  const person = foundRow(
    await db.query.schoolPeople.findFirst({
      where: { id: personId },
      with: { contacts: { columns: { language: true }, orderBy: { createdAt: "asc" } } },
    }),
  );

  return pickLanguage({ contacts: person.contacts, person, school });
}

/** What these children are called. First names, since it's their own family that reads it. */
export async function readChildNames(
  db: SchoolsDb,
  childIds: readonly string[],
): Promise<string[]> {
  const children = await db.query.schoolPeople.findMany({
    orderBy: (row) => [asc(row.birthDate), asc(row.givenName)],
    where: { id: { in: [...childIds] } },
  });

  return children.map((child) => getFirstName(child));
}

/** The day of the absence a message is about, once it's over: what's read later never says "today". */
export function getPastDay({
  absence,
  now,
  timeZone,
}: {
  absence: { day: Date } | null;
  now: Date;
  timeZone: string;
}): PastDay | null {
  const today = getIsoDay({ now, timeZone });
  const day = absence && toIsoDay(absence.day);
  return day && day < today ? { day, today } : null;
}

async function readTeacher(db: SchoolsDb, asks: MessageAsks | null): Promise<string> {
  const teacher =
    asks?.kind === "meeting"
      ? await db.query.schoolPeople.findFirst({ where: { id: asks.teacherId } })
      : null;

  return teacher ? getFullName(teacher) : "";
}

/** The same message as this person reads it. */
export async function readMessageFor({
  childIds,
  db,
  language,
  message,
  past = null,
}: {
  /** The ones they may still hear about. */
  childIds: readonly string[];
  db: SchoolsDb;
  language: string;
  message: Pick<SchoolMessage, "asks" | "language" | "translations" | "words">;
  past?: PastDay | null;
}): Promise<ComposedMessage> {
  const asks = readAsks(message.asks);

  return composeMessage({
    asks,
    children: await readChildNames(db, childIds),
    language,
    original: { language: message.language, words: message.words },
    past,
    teacher: await readTeacher(db, asks),
    translations: readTranslations(message.translations),
  });
}

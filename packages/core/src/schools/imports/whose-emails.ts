import { type Place } from "../places/find-place";
import {
  type ListAdult,
  type ListAnswers,
  type ListContact,
  type ListStudent,
} from "./list-contract";

export function joinContacts(contacts: readonly ListContact[]): ListContact[] {
  return contacts.filter(
    ({ address, channel }, index) =>
      contacts.findIndex((one) => one.address === address && one.channel === channel) === index,
  );
}

/** Two lines with one email are one student, whoever the email turns out to be of. */
export function withEmails<T extends Pick<ListStudent, "contacts" | "emails">>(
  student: T,
): Omit<T, "contacts"> & { contacts: { address: string }[] } {
  const { contacts, emails } = student;
  return { ...student, contacts: [...contacts, ...emails.map((address) => ({ address }))] };
}

/** Younger than this, an email beside a child's name is their home's, and nobody is asked. */
const OWN_EMAIL_FROM_AGE = 12;
const GROWN_UP = 18;

/** Where everyone is a grown-up, an email beside a name is that person's. */
export function whoseEmails({ answers, place }: { answers: ListAnswers; place: Place }) {
  const ages = place.stages.flatMap(({ grades }) => grades.map(({ age }) => age));
  const isForGrownUps = ages.length > 0 && ages.every((age) => age >= GROWN_UP);
  return answers.emails ?? (isForGrownUps ? "students" : undefined);
}

export function findEmailDoubt({
  answers,
  place,
  students,
}: {
  answers: ListAnswers;
  place: Place;
  students: (Pick<ListStudent, "grades"> & { unsaid: string[] })[];
}): string | null {
  const old = new Set(
    place.stages.flatMap(({ grades }) =>
      grades.filter(({ age }) => age >= OWN_EMAIL_FROM_AGE).map(({ key }) => key),
    ),
  );

  const asked = students.find(
    ({ grades, unsaid }) =>
      unsaid.length > 0 && Object.values(grades).some((grade) => grade && old.has(grade)),
  );

  return answers.emails ? null : (asked?.unsaid[0] ?? null);
}

/** An email two students have, or one of their parents, is nobody's own: it goes with how to reach their home. */
export function settleEmails(
  students: readonly (ListStudent & { unsaid: string[] })[],
  adults: readonly ListAdult[],
): ListStudent[] {
  const uses = Map.groupBy(
    students.flatMap(({ emails }) => emails),
    (email) => email,
  );

  const addressesOf = new Map(
    adults.map(({ contacts, id }) => [id, contacts.map(({ address }) => address)] as const),
  );

  return students.map(({ unsaid: _unsaid, ...student }) => {
    const family = new Set(student.adults.flatMap(({ adultId }) => addressesOf.get(adultId) ?? []));
    const isOwn = (email: string) => uses.get(email)?.length === 1 && !family.has(email);
    const shared = student.emails.filter((email) => !isOwn(email) && !family.has(email));

    return {
      ...student,
      contacts: joinContacts([
        ...student.contacts,
        ...shared.map((address) => ({ address, channel: "email" as const })),
      ]),
      emails: student.emails.filter((email) => isOwn(email)),
    };
  });
}

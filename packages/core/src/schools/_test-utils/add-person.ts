import { type SchoolPerson, foundRow, tables } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";

type New<Table extends "contacts" | "guardians" | "schoolPeople" | "schoolRoles"> =
  (typeof tables)[Table]["$inferInsert"];

type NewPerson = New<"schoolPeople"> & {
  children?: Omit<New<"guardians">, "adultId">[];
  contacts?: Omit<New<"contacts">, "personId">[];
  roles?: Omit<New<"schoolRoles">, "personId">[];
};

/** Somebody at a school, with the children, the addresses and the jobs they have there. */
export async function addPerson(
  db: SchoolsDb,
  { children = [], contacts = [], roles = [], ...own }: NewPerson,
): Promise<SchoolPerson> {
  const person = await db.insert(tables.schoolPeople).values(own).returning().then(foundRow);
  const personId = person.id;

  if (children.length > 0) {
    await db
      .insert(tables.guardians)
      .values(children.map((child) => ({ ...child, adultId: personId })));
  }

  if (contacts.length > 0) {
    await db.insert(tables.contacts).values(contacts.map((contact) => ({ ...contact, personId })));
  }

  if (roles.length > 0) {
    await db.insert(tables.schoolRoles).values(roles.map((role) => ({ ...role, personId })));
  }

  return person;
}

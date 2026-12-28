import "server-only";
import { foundRow, matching, tables } from "@zoonk/db";
import { refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { readEmails, readPhones } from "../imports/read-contacts";
import { isChildsEmail } from "./student-emails";

/** Writes how to reach an adult, as the school's country writes phones, or uses again what was stopped. */
export async function keepContact({
  address,
  db,
  language,
  personId,
  place,
}: {
  address: string;
  db: SchoolsDb;
  language: string | null;
  personId: string;
  place: string;
}) {
  const [found] = [...readEmails(address), ...readPhones({ place, text: address }).contacts];

  if (!found) {
    return refuse("unreadable");
  }

  // The child would open their family's page with it.
  if (await isChildsEmail(db, { address: found.address, adultId: personId })) {
    return refuse("studentEmail");
  }

  const key = { ...found, personId };

  await db
    .insert(tables.contacts)
    .values({ ...key, language })
    .onConflictDoNothing();

  return foundRow(
    await db
      .update(tables.contacts)
      .set({ returnedAt: null, stoppedAt: null, ...(language && { language }) })
      .where(matching.contacts(key))
      .returning(),
  );
}

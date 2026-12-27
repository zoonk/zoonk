import { z } from "zod";
import { type SchoolFacts } from "../access/school-facts";
import { showAddress } from "../imports/read-contacts";
import { pickLanguage } from "../messages/read-message";

export const contactSchema = z.object({
  address: z.string(),
  channel: z.enum(["call", "email", "text", "whatsapp"]),
  id: z.string(),
  isStopped: z.boolean(),
  language: z.string(),
  /** The address as people write it: "(503) 555-0123". */
  shown: z.string(),
});

export const CONTACTS = {
  columns: { address: true, channel: true, id: true, language: true, stoppedAt: true },
  orderBy: { createdAt: "asc" },
} as const;

type ContactRow = Omit<z.output<typeof contactSchema>, "isStopped" | "language" | "shown"> & {
  language: string | null;
  stoppedAt: Date | null;
};

/** Each with the language we'd write to them in, so the office sees it before the first message. */
export function toContacts({
  contacts,
  person,
  school,
}: {
  contacts: ContactRow[];
  person: { languages: string[] };
  school: SchoolFacts;
}) {
  const language = pickLanguage({ contacts, person, school });

  return contacts.map(({ stoppedAt, ...contact }) => ({
    ...contact,
    isStopped: stoppedAt !== null,
    language: contact.language ?? language,
    shown: showAddress({ address: contact.address, place: school.place }),
  }));
}

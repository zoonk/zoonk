import { type SchoolsDb } from "../access/in-schools";

/** More than any one school's families read, so an odd list never asks for a hundred. */
const MOST_LANGUAGES = 12;

/** The languages this school's families read, as each adult would be written to. */
export async function listFamilyLanguages(db: SchoolsDb): Promise<string[]> {
  const adults = await db.query.schoolPeople.findMany({
    columns: { languages: true },
    where: { children: { maySee: true } },
    with: { contacts: { columns: { language: true }, orderBy: { createdAt: "asc" } } },
  });

  const read = adults.flatMap(({ contacts, languages }) => {
    const said = contacts.find(({ language }) => language)?.language;
    return said ?? languages[0] ?? [];
  });

  return [...new Set(read)].slice(0, MOST_LANGUAGES);
}

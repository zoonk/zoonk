import { type SchoolsDb } from "../access/in-schools";

/** More than any one school's families read, so an odd list never asks for a hundred. */
const MOST_LANGUAGES = 12;

/** The languages this school's families read, as each adult would be written to. */
export async function listFamilyLanguages(db: SchoolsDb): Promise<string[]> {
  const adults = await db.schoolPerson.findMany({
    select: {
      contacts: { orderBy: { createdAt: "asc" }, select: { language: true } },
      languages: true,
    },
    where: { children: { some: { maySee: true } } },
  });

  const read = adults.flatMap(({ contacts, languages }) => {
    const said = contacts.find(({ language }) => language)?.language;
    return said ?? languages[0] ?? [];
  });

  return [...new Set(read)].slice(0, MOST_LANGUAGES);
}

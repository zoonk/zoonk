import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { NAME_PARTS } from "../keys/key-students";
import { toNameWords } from "./hide-names";

/** Every word somebody at this school is called by, for taking them out of what a model reads. */
export async function listNameWords(db: SchoolsDb): Promise<string[]> {
  const people = await db.schoolPerson.findMany({ select: NAME_PARTS });

  return toNameWords(people.flatMap((person) => Object.values(person)));
}

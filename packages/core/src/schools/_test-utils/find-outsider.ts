import { type Persona, type SchoolWorld } from "./school-world";

const WHOLE_SCHOOL = new Set<Persona>([
  "coordinator",
  "counselor",
  "finance",
  "office",
  "principal",
  "townOffice",
]);

const ONE_CLASS = new Set<Persona>(["homeroom", "mathTeacher", "substitute"]);

/** The children of the first school this person has nothing to do with. */
function listOutsiders(persona: Persona, { classmate, elsewhere }: SchoolWorld["others"]) {
  if (WHOLE_SCHOOL.has(persona)) {
    return [];
  }

  return ONE_CLASS.has(persona) ? [elsewhere] : [elsewhere, classmate];
}

/**
 * What in an answer names a child this person has nothing to do with, by an id or a name. The permission
 * test's cases say who gets in. This says what came out: a read about one child has the whole school to
 * read from, and only its writer keeps it to that child.
 */
export function findOutsider({
  data,
  persona,
  world,
}: {
  data: unknown;
  persona: Persona;
  world: SchoolWorld;
}): string | null {
  const names = listOutsiders(persona, world.others).flatMap((child) => [
    ...child.ids,
    ...child.name,
  ]);

  return names.length === 0
    ? null
    : (new RegExp(`\\b(?:${names.join("|")})\\b`, "u").exec(JSON.stringify(data) ?? "")?.[0] ??
        null);
}

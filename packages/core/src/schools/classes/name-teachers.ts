import { type SchoolPerson, type SchoolRole } from "@zoonk/db";
import { getFullName } from "../day/shown-name";

type Held = Pick<SchoolRole, "role"> & {
  person: Pick<SchoolPerson, "calledName" | "familyName" | "givenName">;
};

type Asked = { ofClass: readonly Held[]; ofSubject: readonly Held[] };

const pick = (roles: readonly Held[], role: string) => roles.filter((one) => one.role === role);

/** Everyone who teaches a subject: those named for it, or else whoever has the whole class. */
export function listTeacherNames({ ofClass, ofSubject }: Asked): string[] {
  // A school may have made a teaching role of its own.
  const teachers =
    [pick(ofSubject, "teacher"), pick(ofClass, "teacher"), ofSubject, ofClass].find(
      (some) => some.length > 0,
    ) ?? [];

  return [...new Set(teachers.map(({ person }) => getFullName(person)))];
}

/** The same in one line. Null while nobody does. */
export function nameTeachers(asked: Asked): string | null {
  return listTeacherNames(asked).join(", ") || null;
}

/** Who a class has today: whoever stands in for its teacher until a day comes before them. */
export function nameTeachersToday(asked: {
  ofClass: readonly (Held & Pick<SchoolRole, "endsAt">)[];
  ofSubject: readonly (Held & Pick<SchoolRole, "endsAt">)[];
}): string | null {
  const standingIn = [...asked.ofSubject, ...asked.ofClass].find(
    ({ endsAt, role }) => role === "substitute" && endsAt !== null,
  );

  return standingIn ? getFullName(standingIn.person) : nameTeachers(asked);
}

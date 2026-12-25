import { type SchoolPerson, type SchoolRole } from "@zoonk/db";
import { getFullName } from "../day/shown-name";

type Held = Pick<SchoolRole, "role"> & { person: SchoolPerson };

const pick = (roles: readonly Held[], role: string) => roles.filter((one) => one.role === role);

/** Everyone who teaches a subject by name: those named for it, or else whoever has the whole class. */
export function nameTeachers({
  ofClass,
  ofSubject,
}: {
  ofClass: readonly Held[];
  ofSubject: readonly Held[];
}): string | null {
  // A school may have made a teaching role of its own.
  const teachers =
    [pick(ofSubject, "teacher"), pick(ofClass, "teacher"), ofSubject, ofClass].find(
      (some) => some.length > 0,
    ) ?? [];

  return [...new Set(teachers.map(({ person }) => getFullName(person)))].join(", ") || null;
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

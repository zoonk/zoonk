import "server-only";
import { readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClasses } from "@zoonk/core/schools/classes/get-classes";
import { getPeople } from "@zoonk/core/schools/people/get-people";
import { pickClass } from "./class-row";

/** The students or the families of the class that's picked, so a school of 1,800 is never one list. */
export async function readClassPeople({
  kind,
  schoolId,
  searchParams,
}: {
  kind: "families" | "students";
  schoolId: string;
  searchParams: Promise<{ class?: string | string[] }>;
}) {
  const [params, classes] = await Promise.all([searchParams, getClasses({ schoolId })]);
  const data = readyOrMissing(classes);
  const picked = pickClass({ data, id: readId(params.class) });

  const { people } = readyOrMissing(
    await getPeople({ classId: picked?.id, kind, query: "", schoolId, skip: 0 }),
  );

  return { data, people, picked };
}

import "server-only";
import { z } from "zod";
import { defineSchoolList } from "../access/define-school-capability";
import { askSchool } from "../access/run-school-capability";
import { getFullName } from "../day/shown-name";

/** Who the signed-in student is, for the menu under their name. */
export const listMe = defineSchoolList({
  area: "people",
  audiences: ["student"],
  from: () => "everySchool",
  input: z.strictObject({}),
  name: "listMe",
  output: z.object({
    me: z
      .object({
        className: z.string().nullable(),
        name: z.string(),
        personId: z.string(),
        schoolId: z.string(),
      })
      .nullable(),
  }),
  run: async ({ personIds, reach }) => {
    const person = await reach.schoolPerson.findFirst({ where: { id: { in: [...personIds] } } });

    const enrollment = await reach.enrollment.findFirst({
      include: { schoolClass: { select: { name: true } } },
      where: { endsOn: null, kind: "main", personId: { in: [...personIds] } },
    });

    return {
      me: person && {
        className: enrollment?.schoolClass.name ?? null,
        name: getFullName(person),
        personId: person.id,
        schoolId: person.schoolId,
      },
    };
  },
});

/** Null for anyone who isn't a student. */
export async function getMe() {
  "use cache: private";

  const answer = await askSchool(listMe, {});
  return answer.status === "ready" ? answer.data.me : null;
}

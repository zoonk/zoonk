import "server-only";
import { cacheTag } from "next/cache";
import { askSchool } from "../access/run-school-capability";
import { getSchoolTag } from "../access/school-tags";
import { seeClassChoices } from "./class-choices";
import { seeContacts } from "./family";
import { listPeople } from "./list-people";
import { seePerson } from "./see-person";

export async function getPeople(input: {
  classId?: string;
  kind: "families" | "staff" | "students";
  query: string;
  schoolId: string;
  skip: number;
}) {
  "use cache: private";

  return askSchool(listPeople, input);
}

export async function getPerson({ personId }: { personId: string }) {
  "use cache: private";

  const answer = await askSchool(seePerson, { personId });

  if (answer.status === "ready") {
    // It says who a message about them gets to.
    cacheTag(getSchoolTag({ area: "contacts", schoolId: answer.data.schoolId }));
  }

  return answer;
}

export async function getContacts({ personId }: { personId: string }) {
  "use cache: private";

  return askSchool(seeContacts, { personId });
}

export async function getClassChoices({ schoolId }: { schoolId: string }) {
  "use cache: private";

  return askSchool(seeClassChoices, { schoolId });
}

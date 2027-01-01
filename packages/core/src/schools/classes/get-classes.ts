import "server-only";
import { askSchool } from "../access/run-school-capability";
import { getSharedCurricula, listPlaceCurricula } from "../curricula/shared-curricula";
import { listClasses } from "./list-classes";
import { readCourseTitles } from "./name-courses";
import { seeClassSetup } from "./see-class-setup";
import { seeNewClass } from "./see-new-class";
import { listTeachers } from "./teachers";
import { seeTeachingChoices } from "./teaching-choices";

/** A teacher's classes with how far each subject is through its year, or every class of the school. */
export async function getClasses({ schoolId }: { schoolId: string }) {
  "use cache: private";

  return askSchool(listClasses, { schoolId });
}

/** One class's setup, with the names of what each subject follows and could follow. */
export async function getClassSetup({ classId }: { classId: string }) {
  "use cache: private";

  const answer = await askSchool(seeClassSetup, { classId });

  if (answer.status !== "ready") {
    return answer;
  }

  const { place, subjects, ...rest } = answer.data;
  const ofPlace = await listPlaceCurricula(place);
  const known = new Set(ofPlace.map(({ publisherId }) => publisherId));

  const chosen = subjects.flatMap(({ grades }) =>
    grades.flatMap(({ curriculum }) => curriculum ?? []),
  );

  const [others, titles] = await Promise.all([
    getSharedCurricula([...new Set(chosen)].filter((id) => !known.has(id)).toSorted()),
    readCourseTitles({ languages: rest.languages, subjectKeys: subjects.map(({ key }) => key) }),
  ]);

  return {
    data: { ...rest, curricula: [...ofPlace, ...others], subjects, titles },
    status: answer.status,
  };
}

export async function getTeachers({ schoolId }: { schoolId: string }) {
  "use cache: private";

  return askSchool(listTeachers, { schoolId });
}

export async function getNewClass({ schoolId }: { schoolId: string }) {
  "use cache: private";

  return askSchool(seeNewClass, { schoolId });
}

export async function getTeachingChoices({ schoolId }: { schoolId: string }) {
  "use cache: private";

  return askSchool(seeTeachingChoices, { schoolId });
}

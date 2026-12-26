import "server-only";
import { askSchool } from "../access/run-school-capability";
import { getSharedCurricula, listPlaceCurricula } from "../curricula/shared-curricula";
import { seeSchoolTools } from "./change-tools";
import { seeCurricula } from "./curricula";
import { seeGrading } from "./grading";

export async function getSchoolTools({ schoolId }: { schoolId: string }) {
  "use cache: private";

  return askSchool(seeSchoolTools, { schoolId });
}

export async function getGrading({ yearId }: { yearId: string }) {
  "use cache: private";

  return askSchool(seeGrading, { yearId });
}

/** What each subject follows, with every curriculum it could: the place's, the school's own and the one it has. */
export async function getCurricula({ yearId }: { yearId: string }) {
  "use cache: private";

  const answer = await askSchool(seeCurricula, { yearId });

  if (answer.status !== "ready") {
    return answer;
  }

  const { followed, own, place, ...rest } = answer.data;
  const ofPlace = await listPlaceCurricula(place);
  const known = new Set([...ofPlace, ...own].map(({ publisherId }) => publisherId));

  const others = await getSharedCurricula(
    [...new Set(followed.flatMap(({ curriculum }) => curriculum ?? []))]
      .filter((id) => !known.has(id))
      .toSorted(),
  );

  return {
    data: { ...rest, curricula: [...ofPlace, ...others], followed, own },
    status: answer.status,
  };
}

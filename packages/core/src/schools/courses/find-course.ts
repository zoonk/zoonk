import "server-only";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { cacheLife, cacheTag } from "next/cache";
import { COURSE_LIST_CACHE_TAG, SCHOOL_LIBRARY_CACHE_TAG } from "../../cache/tags";
import { findPlacedCourse, readCoursePlace } from "../../library/official-units/place-course";
import { readSharedLibrary } from "../access/shared-library";
import { type FollowedCourse, type OfficialCourse } from "./followed-course";

/** A curriculum's own course for one grade. Null until somebody wrote its first lesson. */
async function findOfficialCourseId({
  curriculum,
  ...place
}: OfficialCourse): Promise<string | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(COURSE_LIST_CACHE_TAG, SCHOOL_LIBRARY_CACHE_TAG);

  const framework = await readSharedLibrary((client) =>
    client.query.curriculumFrameworks.findFirst({
      columns: { id: true },
      where: { publisherId: curriculum, schoolId: SHARED_LIBRARY },
    }),
  );

  return framework ? findPlacedCourse({ ...place, curriculumId: framework.id }) : null;
}

/** For a capability's `complete`: a course is everyone's, so it's found after the school answered. */
export async function findCourseId({ courseId, official }: FollowedCourse): Promise<string | null> {
  return courseId ?? (official && (await findOfficialCourseId(official)));
}

/** The same, of what a list says of each: whatever has no course stays, with none. */
export function findCourseIds<One extends FollowedCourse>(rows: readonly One[]): Promise<One[]> {
  return Promise.all(rows.map(async (row) => ({ ...row, courseId: await findCourseId(row) })));
}

/** For a change's `load`: which curriculum, grade and subject a course is of, to compare with a class's. */
export async function readCourseHome(
  id: string,
): Promise<{ id: string; official: OfficialCourse | null }> {
  const place = await readCoursePlace(id);

  if (!place) {
    return { id, official: null };
  }

  const { curriculumId, ...official } = place;

  const framework = await readSharedLibrary((client) =>
    client.query.curriculumFrameworks.findFirst({
      columns: { publisherId: true },
      where: { id: curriculumId, schoolId: SHARED_LIBRARY },
    }),
  );

  return { id, official: framework ? { ...official, curriculum: framework.publisherId } : null };
}

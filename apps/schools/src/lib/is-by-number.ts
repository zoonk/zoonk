import "server-only";
import { findPlace } from "@zoonk/core/schools/places/find-place";
import { getMySchools } from "@zoonk/core/schools/schools/my-schools";

/** Whether this school keeps its classes' lists by each student's number, as its country does. */
export async function isByNumber(schoolId: string): Promise<boolean> {
  const mine = await getMySchools();
  const school = mine?.schools.find(({ id }) => id === schoolId);
  return school !== undefined && findPlace({ code: school.place }).rollOrder === "number";
}

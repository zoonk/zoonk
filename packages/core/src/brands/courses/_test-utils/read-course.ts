import { type BrandCourseDetail, getBrandCourse } from "../get-brand-course";

export type CoursePlace = { courseId: string; organizationId: string };

/** A course as its team finds it. */
export async function readCourse(place: CoursePlace): Promise<BrandCourseDetail> {
  const answer = await getBrandCourse(place);

  if (answer.status !== "ready") {
    throw new Error(`Expected a course, got ${answer.status}`);
  }

  return answer.course;
}

export const listLessons = ({ chapters }: BrandCourseDetail) =>
  chapters.flatMap(({ lessons }) => lessons);

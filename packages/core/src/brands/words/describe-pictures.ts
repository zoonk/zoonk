import "server-only";
import { describeCoursePictures } from "@zoonk/ai/tasks/brands/describe-course-pictures";
import { db, foundRow } from "@zoonk/db";
import { type SavedCourse } from "../academy/save-academy";

/** Internal workflow bridge: what to photograph for each of these courses of a company's page. */
export async function describePictures({
  courseIds,
  organizationId,
  runId,
}: {
  courseIds: readonly string[];
  organizationId: string;
  runId: string;
}): Promise<SavedCourse[]> {
  const [{ name }, courses] = await Promise.all([
    db.query.organizations
      .findFirst({ columns: { name: true }, where: { id: organizationId } })
      .then(foundRow),
    db.query.courses.findMany({
      columns: { id: true, title: true },
      orderBy: { id: "asc" },
      where: { id: { in: [...courseIds] }, imageUrl: { isNull: true }, organizationId },
      with: {
        academyCourse: { columns: { line: true }, with: { product: { columns: { name: true } } } },
      },
    }),
  ]);

  if (courses.length === 0) {
    return [];
  }

  const { data } = await describeCoursePictures({
    analytics: { traceId: runId },
    company: name,
    courses: courses.map(({ academyCourse, title }) => ({
      line: academyCourse?.line ?? "",
      product: academyCourse?.product?.name ?? name,
      title,
    })),
  });

  return courses.flatMap(({ id }, index) => {
    const picture = data.pictures[index];
    return picture ? [{ courseId: id, picture }] : [];
  });
}

import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { CURRENT_STEPS } from "../../../library/lessons/lesson-versions";
import { OWN_PICTURE, coverChoiceSchema } from "../../lessons/cover-drawings";
import { toDraft } from "../from-steps";

const ICON = { columns: { name: true } } as const;

/** A lesson of one of the company's page courses, whatever language, hidden or not. */
export async function findPageLesson(
  { lessonId, organizationId }: { lessonId: string; organizationId: string },
  client: TransactionClient = db,
) {
  const course = await client.query.courses.findFirst({
    columns: { id: true, slug: true, title: true },
    where: {
      academyCourse: true,
      archivedAt: { isNull: true },
      courseChapters: { chapter: { lessons: { lessonId } } },
      organizationId,
    },
    with: {
      academyCourse: { with: { icon: ICON, original: { with: { icon: ICON } } } },
      courseChapters: {
        columns: {},
        orderBy: { position: "asc" },
        with: {
          chapter: {
            columns: {},
            with: { lessons: { columns: { lessonId: true }, orderBy: { position: "asc" } } },
          },
        },
      },
    },
  });

  const lesson =
    course &&
    (await client.query.lessons.findFirst({
      columns: { id: true, language: true, title: true },
      where: { id: lessonId },
      with: {
        skills: { columns: { skillId: true } },
        steps: {
          orderBy: { position: "asc" },
          where: CURRENT_STEPS,
          with: { optionPictures: { columns: { mediaAssetId: true, optionId: true } } },
        },
      },
    }));

  const place = course?.academyCourse?.original ?? course?.academyCourse;

  if (!lesson || !place?.kind) {
    return null;
  }

  const ids = course.courseChapters.flatMap(({ chapter }) =>
    chapter.lessons.map((row) => row.lessonId),
  );

  return {
    course: {
      id: course.id,
      isHidden: place.hiddenAt !== null,
      isSeries: ids.length > 1,
      placeId: place.courseId,
      slug: course.slug,
      title: course.title,
    },
    draft: toDraft({
      cover: coverChoiceSchema.safeParse(place.icon?.name ?? OWN_PICTURE).data ?? null,
      kind: place.kind,
      language: lesson.language,
      productId: place.productId,
      steps: lesson.steps,
      title: lesson.title,
    }),
    id: lesson.id,
    place: ids.indexOf(lessonId) + 1,
    skillIds: lesson.skills.map(({ skillId }) => skillId),
    steps: lesson.steps,
    version: lesson.steps[0]?.version ?? 0,
  };
}

export type PageLesson = NonNullable<Awaited<ReturnType<typeof findPageLesson>>>;

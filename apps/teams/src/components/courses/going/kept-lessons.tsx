import { LESSONS_ACROSS } from "@/components/courses/draft/lesson-cards";
import { LessonsSection } from "@/components/courses/lessons-section";
import { type getKeptCourse } from "@/lib/keep-right";
import { getStillRightLessonPath } from "@/lib/training-paths";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";

/** What somebody reads to say whether it's still right, without writing any of it. */
export function KeptLessons({
  company,
  lessons,
  trainingId,
}: Pick<Awaited<ReturnType<typeof getKeptCourse>>, "lessons"> & {
  company: string;
  trainingId: string;
}) {
  return (
    <LessonsSection>
      <PictureCards most={LESSONS_ACROSS}>
        {lessons.map(({ id, picture, title }) => (
          <PictureCard
            key={id}
            open={{ href: getStillRightLessonPath({ company, lessonId: id, trainingId }) }}
            picture={picture}
            title={title}
          />
        ))}
      </PictureCards>
    </LessonsSection>
  );
}

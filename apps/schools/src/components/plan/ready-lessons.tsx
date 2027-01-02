import { getShowLessonPath } from "@/lib/school-paths";
import { type WrittenLesson } from "@zoonk/core/schools/library/library-contract";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PictureCards } from "@zoonk/learn/_components/picture-card";
import { useExtracted } from "next-intl";
import { Door } from "../look/doors";
import { getKindPicture } from "../look/kind-stickers";

/** The students' lessons are there before the plan around them, so whoever waits for it can look at them already. */
export function ReadyLessons({
  classId,
  lessons,
  subjectId,
}: {
  classId: string;
  lessons: readonly WrittenLesson[];
  subjectId: string;
}) {
  const t = useExtracted();

  return (
    lessons.length > 0 && (
      <PageSection>
        <PageSectionTitle>
          {t({ description: "[heading] Lessons that can be used now.", message: "Ready now" })}
        </PageSectionTitle>
        <PictureCards>
          {lessons.map(({ id, minutes, picture, title }) => (
            <Door
              key={id}
              open={{ href: getShowLessonPath({ classId, lessonId: id, subjectId }) }}
              picture={picture ?? getKindPicture("lesson")}
              title={title}
            >
              {t("{minutes, number} min", { minutes })}
            </Door>
          ))}
        </PictureCards>
      </PageSection>
    )
  );
}

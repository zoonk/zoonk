"use client";

import { getTrainingLessonPath } from "@/lib/school-paths";
import { type CourseToTake, type Training } from "@zoonk/core/schools/training/get-training";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PictureCards } from "@zoonk/learn/_components/picture-card";
import { useFormatDuration } from "@zoonk/learn/_utils/time-format";
import { useExtracted } from "next-intl";
import { Door } from "../look/doors";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";
import { CertificateRow } from "./certificate-row";

function toNext({ id, nextLessonId }: CourseToTake) {
  return getTrainingLessonPath({ courseId: id, lessonId: nextLessonId });
}

/** What a teacher takes for themselves: the course they began, what else there is, and what they finished. */
export function TrainingView({
  certificates,
  courses,
}: Pick<Training, "courses"> & {
  certificates: readonly (Training["certificates"][number] & { href: string })[];
}) {
  const t = useExtracted();
  const formatDuration = useFormatDuration();
  const begun = courses.find(({ isBegun }) => isBegun);
  const others = courses.filter((course) => course !== begun);

  const howFar = ({ done, lessons, minutes }: CourseToTake) =>
    [
      t("{done, number} of {lessons, number} lessons", { done, lessons }),
      ...(minutes > 0 ? [formatDuration(minutes)] : []),
    ].join(", ");

  if (courses.length + certificates.length === 0) {
    return (
      <CoverShelf>
        <SchoolCover
          ground="calm"
          picture={getKindPicture("training")}
          title={t("Nothing here yet")}
        />
      </CoverShelf>
    );
  }

  return (
    <>
      {begun && (
        <CoverShelf>
          <SchoolCover
            actions={
              <EnterLink href={toNext(begun)} size="lg">
                {t({ description: "Goes on with work already begun.", message: "Continue" })}
              </EnterLink>
            }
            line={howFar(begun)}
            picture={begun.picture ?? getKindPicture("training")}
            title={begun.title}
          />
        </CoverShelf>
      )}
      {others.length > 0 && (
        <PageSection>
          {begun && <PageSectionTitle>{t("More courses")}</PageSectionTitle>}
          <PictureCards>
            {others.map((course) => (
              <Door
                key={course.id}
                open={{ href: toNext(course) }}
                picture={course.picture ?? getKindPicture("training")}
                title={course.title}
              >
                {course.isBegun
                  ? howFar(course)
                  : t("{count, plural, one {# lesson} other {# lessons}}", {
                      count: course.lessons,
                    })}
              </Door>
            ))}
          </PictureCards>
        </PageSection>
      )}
      {certificates.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Certificates")}</PageSectionTitle>
          <ListGroup as="ul" className="max-w-column">
            {certificates.map(({ code, href, minutes, title }) => (
              <li key={code}>
                <CertificateRow href={href} minutes={minutes} title={title} />
              </li>
            ))}
          </ListGroup>
        </PageSection>
      )}
    </>
  );
}

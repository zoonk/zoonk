import { getGivenPath, getLessonPath } from "@/lib/learn-paths";
import { type seeMyCourses } from "@zoonk/core/teams/today/see-my-courses";
import { CourseCover, CourseShelf } from "@zoonk/learn/_components/course-cover";
import { type Ground } from "@zoonk/learn/_components/ground";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { OwnZoonkCover } from "./own-zoonk-cover";

type Seen = z.output<typeof seeMyCourses.output>;

/** What the company leaves open to anybody, and their own Zoonk, which no company sees. */
export function TakeOne({
  company,
  ground,
  open,
}: Pick<Seen, "open"> & { company: string; ground: Ground }) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description: "Title over courses nobody asked somebody to take.",
          message: "Take one if you like",
        })}
      </PageSectionTitle>
      <CourseShelf>
        {open.map(({ givenId, isDone, isRequired, picture, title }) => (
          <CourseCover
            ground={isRequired ? "neutral" : ground}
            key={givenId}
            mark={
              isDone && (
                <>
                  <DoneMark />
                  <span className="sr-only">{t("Done")}</span>
                </>
              )
            }
            open={{ href: getGivenPath(company, givenId) }}
            picture={picture}
            title={title}
          />
        ))}
        <OwnZoonkCover ground={ground} />
      </CourseShelf>
    </PageSection>
  );
}

/** Only they see it, and only while the course is theirs. */
export function SavedLessons({
  company,
  ground,
  saved,
}: Pick<Seen, "saved"> & { company: string; ground: Ground }) {
  const t = useExtracted();

  return (
    saved.length > 0 && (
      <PageSection>
        <PageSectionTitle>{t("Saved lessons")}</PageSectionTitle>
        <CourseShelf>
          {saved.map(({ givenId, lessonId, title }) => (
            <CourseCover
              ground={ground}
              key={`${givenId}:${lessonId}`}
              open={{ href: getLessonPath({ company, givenId, lessonId }) }}
              picture={getSticker("open book")}
              title={title}
            />
          ))}
        </CourseShelf>
      </PageSection>
    )
  );
}

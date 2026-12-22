import { Field, Headline, em } from "@/components/marketing/poster-field";
import { type LibraryChapterRoute } from "@/data/catalog/resolve-catalog-route";
import { getChapterHref } from "@/lib/public/public-hrefs";
import { getLevelLabels } from "@/lib/public/public-labels";
import { getCoursePathExample } from "@zoonk/core/catalog/course-plan-example";
import { FactSegments } from "@zoonk/learn/_components/task-meta";
import { getCourseHref } from "@zoonk/learner-web/data/courses/course-href";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { ChevronRightIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { COURSE_OUTLINE_ID } from "./course-outline";
import { type CourseTone } from "./course-tone";

/** This chapter and the ones after it; at the course's end, the last ones. */
const SHOWN = 4;

/** Where a chapter sits in its course: this one and the ones after it, then the way to them all. */
export async function CoursePlace({
  params,
  route,
  tone,
}: {
  params: { brandSlug: string; courseSlug: string };
  route: Pick<LibraryChapterRoute, "chapter" | "course" | "number" | "outline" | "total">;
  tone: CourseTone;
}) {
  const { chapter, course, number, outline, total } = route;

  if (total < 2) {
    return null;
  }

  const chapters = outline.levels.flatMap((band) =>
    band.chapters.map((item) => ({ item, level: band.level })),
  );

  const [t, tMarketing, levelLabels, { chapterAreas }] = await Promise.all([
    getExtracted(),
    getExtracted("marketing"),
    getLevelLabels({ audience: outline.audience }),
    getCoursePathExample(course),
  ]);

  const level = chapters.find(({ item }) => item.id === chapter.id)?.level;
  const start = Math.max(0, Math.min(number - 1, chapters.length - SHOWN));
  const shown = chapters.slice(start, start + SHOWN);

  return (
    <Field aria-labelledby="course-place" tone="paper">
      <div className="st-wrap st-room st-whole">
        <div className="st-whole-words">
          <Headline id="course-place" size="small">
            {tMarketing.rich({
              description:
                "On a chapter's page, over the chapters around it. {course} is the course's name. <em> marks it, on its own line.",
              message: "Part of <em>{course}</em>",
              values: { course: course.title, em },
            })}
          </Headline>
          <p className="st-note">
            <FactSegments
              facts={[
                t("Chapter {number}", { number: String(number) }),
                chapterAreas?.get(chapter.id) ?? (level && levelLabels[level]),
              ]}
            />
          </p>
        </div>

        <div>
          <ol className="st-outline" start={start + 1}>
            {shown.map(({ item }, index) => {
              const here = item.id === chapter.id;

              const lessons = t("{count, plural, one {# lesson} other {# lessons}}", {
                count: item.lessons.length,
              });

              return (
                <li className="st-chapter" key={item.id}>
                  <i className="st-chapter-number" data-tone={tone}>
                    {start + index + 1}
                  </i>
                  {here ? (
                    <b aria-current="page" className="st-chapter-name">
                      {item.title}
                    </b>
                  ) : (
                    <Link
                      className="st-chapter-name"
                      href={getChapterHref({ ...params, chapterSlug: item.slug })}
                    >
                      {item.title}
                    </Link>
                  )}
                  <span className="st-chapter-count">{here ? t("This chapter") : lessons}</span>
                </li>
              );
            })}
          </ol>

          <Link
            className="st-more st-whole-more"
            href={`${getCourseHref(params)}#${COURSE_OUTLINE_ID}`}
          >
            {tMarketing("See the whole course")}
            <ChevronRightIcon aria-hidden="true" />
          </Link>
        </div>
      </div>
    </Field>
  );
}

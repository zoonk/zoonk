import { type LibraryChapterRoute } from "@/data/catalog/resolve-catalog-route";
import { getCourseHref } from "@/data/courses/course-href";
import { Link } from "@/i18n/navigation";
import { getChapterHref } from "@/lib/public/public-hrefs";
import { getLevelLabels } from "@/lib/public/public-labels";
import { FactSegments } from "@zoonk/learn/_components/task-meta";
import { ChevronRightIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { COURSE_OUTLINE_ID } from "./course-outline";

/** This chapter and the ones after it; at the course's end, the last ones. */
const SHOWN = 4;

/**
 * Where a chapter sits in its course: a meter with a part per chapter and this one filled, then this
 * chapter and the next ones, each a link, and the way to every chapter.
 */
export async function CoursePlace({
  params,
  route,
}: {
  params: { brandSlug: string; courseSlug: string };
  route: Pick<LibraryChapterRoute, "chapter" | "course" | "number" | "outline" | "total">;
}) {
  const { chapter, course, number, outline, total } = route;

  const chapters = outline.levels.flatMap((band) =>
    band.chapters.map((item) => ({ item, level: band.level })),
  );

  const [t, levelLabels] = await Promise.all([
    getExtracted(),
    getLevelLabels({ audience: outline.audience }),
  ]);

  const level = chapters.find(({ item }) => item.id === chapter.id)?.level;
  const start = Math.max(0, Math.min(number - 1, chapters.length - SHOWN));
  const shown = chapters.slice(start, start + SHOWN);

  return (
    <section aria-labelledby="course-place" className="st-sec st-wrap">
      <div className="st-ohead">
        <h2 className="st-h2 st-trim" id="course-place">
          {t("Part of {course}", { course: course.title })}
        </h2>
        <p className="st-gline st-ohead-facts st-trim">
          <FactSegments
            facts={[
              t("Chapter {number} of {total}", { number: String(number), total: String(total) }),
              level && levelLabels[level],
            ]}
          />
        </p>
      </div>

      <div aria-hidden="true" className="st-meter">
        {chapters.map(({ item }) => (
          <i data-on={item.id === chapter.id || undefined} key={item.id} />
        ))}
      </div>

      <ol className="st-nexts">
        {shown.map(({ item }, index) => {
          const itemNumber = start + index + 1;
          const here = item.id === chapter.id;

          const lessons = t("{count, plural, one {# lesson} other {# lessons}}", {
            count: item.lessons.length,
          });

          return (
            <li className="st-next" data-here={here || undefined} key={item.id}>
              <i className="st-och-num">{String(itemNumber).padStart(2, "0")}</i>
              {here ? (
                <b className="st-next-title" aria-current="page">
                  {item.title}
                </b>
              ) : (
                <Link
                  className="st-next-title"
                  href={getChapterHref({ ...params, chapterSlug: item.slug })}
                >
                  {item.title}
                </Link>
              )}
              <span className="st-next-what">
                {here ? <FactSegments facts={[t("This chapter"), lessons]} /> : lessons}
              </span>
            </li>
          );
        })}
      </ol>

      <Link className="st-more st-place-all" href={`${getCourseHref(params)}#${COURSE_OUTLINE_ID}`}>
        {t("{count, plural, one {See the chapter} other {See all # chapters}}", { count: total })}
        <ChevronRightIcon aria-hidden="true" />
      </Link>
    </section>
  );
}

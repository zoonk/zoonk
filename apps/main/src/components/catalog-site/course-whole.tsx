import { SectionNumber } from "@/components/marketing/site-pieces";
import { type LibraryChapterRoute } from "@/data/catalog/resolve-catalog-route";
import { getCourseHref } from "@/data/courses/course-href";
import { Link } from "@/i18n/navigation";
import { getLibraryOutlineStats } from "@/lib/public/library-outline";
import { getTotalDurationLabel } from "@/lib/public/public-labels";
import { getCoursePromise } from "@zoonk/core/courses/course-landing-page";
import { ChevronRightIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

/** The course a lesson belongs to: its promise and its size, and the way to its page. */
export async function CourseWhole({
  params,
  route,
}: {
  params: { brandSlug: string; courseSlug: string };
  route: Pick<LibraryChapterRoute, "course" | "outline">;
}) {
  const { course, outline } = route;
  const stats = getLibraryOutlineStats(outline);

  const [tMarketing, duration] = await Promise.all([
    getExtracted("marketing"),
    getTotalDurationLabel(stats.totalMinutes),
  ]);

  const promise = getCoursePromise(course);

  return (
    <section aria-labelledby="course-whole" className="st-sec st-whole st-wrap st-grid">
      <div className="st-whole-text">
        <SectionNumber name={course.title} />
        <h2 className="st-h2 st-trim" id="course-whole">
          {tMarketing("One lesson of a whole course.")}
        </h2>
        {promise && <p className="st-lead st-trim">{promise}</p>}
      </div>

      <div className="st-whole-facts">
        <dl className="st-facts">
          <div>
            <dt>{tMarketing("Chapters")}</dt>
            <dd>{stats.chapterCount}</dd>
          </div>
          <div>
            <dt>{tMarketing("Lessons")}</dt>
            <dd>{stats.lessonCount}</dd>
          </div>
          <div>
            <dt>
              {tMarketing({
                description:
                  "Labels how long the whole course takes, beside a duration such as “12 h”: the length of time, never a time of day.",
                id: "courseTotalTime",
                message: "Length",
              })}
            </dt>
            <dd>{duration}</dd>
          </div>
        </dl>

        <Link className="st-more st-whole-go" href={getCourseHref(params)}>
          {tMarketing("See the whole course")}
          <ChevronRightIcon aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

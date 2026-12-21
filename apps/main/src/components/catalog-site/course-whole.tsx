import { SectionNumber } from "@/components/marketing/site-pieces";
import { type LibraryChapterRoute } from "@/data/catalog/resolve-catalog-route";
import { getCourseHref } from "@/data/courses/course-href";
import { Link } from "@/i18n/navigation";
import { getCoursePromise } from "@zoonk/core/courses/course-landing-page";
import { ChevronRightIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

/** The course a lesson belongs to: its promise and the way to its page. */
export async function CourseWhole({
  params,
  route,
}: {
  params: { brandSlug: string; courseSlug: string };
  route: Pick<LibraryChapterRoute, "course">;
}) {
  const { course } = route;
  const tMarketing = await getExtracted("marketing");
  const promise = getCoursePromise(course);

  return (
    <section aria-labelledby="course-whole" className="st-sec st-whole st-wrap st-grid">
      <div className="st-whole-text">
        <SectionNumber name={course.title} />
        <h2 className="st-h2 st-trim" id="course-whole">
          {tMarketing("One lesson of a whole course.")}
        </h2>
        {promise && <p className="st-lead st-trim">{promise}</p>}
        <Link className="st-more st-whole-go" href={getCourseHref(params)}>
          {tMarketing("See the whole course")}
          <ChevronRightIcon aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

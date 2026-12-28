import { type FollowedBrand } from "@zoonk/core/brands/directory/contract";
import { useExtracted } from "next-intl";
import { getCourseHref } from "../data/courses/course-href";

export function NewMark() {
  const t = useExtracted();

  return (
    <span className="bg-success size-2 shrink-0 rounded-full">
      <span className="sr-only">
        {t({
          description:
            "Read by screen readers for the dot beside a brand with something the person hasn't opened yet.",
          message: "New",
        })}
      </span>
    </span>
  );
}

/**
 * What a followed brand's newest thing opens: the course that teaches it while it's new, and the
 * brand's page after that, where someone unfollows.
 */
export function getNewsHref({ isNew, news, slug }: Pick<FollowedBrand, "isNew" | "news" | "slug">) {
  return isNew && news?.courseSlug
    ? getCourseHref({ brandSlug: slug, courseSlug: news.courseSlug })
    : `/b/${slug}`;
}

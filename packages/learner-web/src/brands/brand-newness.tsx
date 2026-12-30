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
 * What a followed brand's newest thing opens: its lesson, course or job while it's new, and the
 * brand's page after that, where someone unfollows.
 */
export function getNewsHref({ isNew, news, slug }: Pick<FollowedBrand, "isNew" | "news" | "slug">) {
  if (isNew && news?.courseSlug) {
    return getCourseHref({ brandSlug: slug, courseSlug: news.courseSlug });
  }

  if (isNew && news?.lessonSlug) {
    return `/b/${slug}/lessons/${news.lessonSlug}`;
  }

  return isNew && news?.openingSlug ? `/b/${slug}/jobs/${news.openingSlug}` : `/b/${slug}`;
}

/** What a brand's newest thing is called. A job says it's one, since its title alone doesn't. */
export function useNewsTitle() {
  const t = useExtracted();

  return ({ openingSlug, title }: NonNullable<FollowedBrand["news"]>) =>
    openingSlug
      ? t({
          description: "Under a company someone follows: a job it just posted. {job} is its title.",
          message: "New job: {job}",
          values: { job: title },
        })
      : title;
}

"use client";

import { type FollowedBrand } from "@zoonk/core/brands/directory/contract";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { useExtracted } from "next-intl";
import { getCourseHref } from "../data/courses/course-href";
import { BrandMark } from "./brand-mark";
import { sendNewsSeen } from "./follow-request";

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
 * What a followed brand's newest thing opens: its course or its job while it's new, and the brand's
 * page after that, where someone unfollows.
 */
export function getNewsHref({ isNew, news, slug }: Pick<FollowedBrand, "isNew" | "news" | "slug">) {
  if (isNew && news?.courseSlug) {
    return getCourseHref({ brandSlug: slug, courseSlug: news.courseSlug });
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

/** Today's one row from a followed brand. */
export function BrandNews({ brand }: { brand: FollowedBrand }) {
  const toTitle = useNewsTitle();

  return (
    <ListGroup data-slot="brand-news">
      <ListRowLink
        href={getNewsHref(brand)}
        onClick={() => {
          if (brand.isNew) {
            sendNewsSeen({ id: brand.id, kind: "brand" });
          }
        }}
      >
        <ListRowLeading>
          <BrandMark brand={brand} />
        </ListRowLeading>
        <ListRowContent className="py-2">
          <ListRowTitle>{brand.name}</ListRowTitle>
          {brand.news && <ListRowDescription>{toTitle(brand.news)}</ListRowDescription>}
        </ListRowContent>
        {brand.isNew && (
          <ListRowTrailing>
            <NewMark />
          </ListRowTrailing>
        )}
      </ListRowLink>
    </ListGroup>
  );
}

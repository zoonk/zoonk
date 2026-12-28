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
 * What a followed brand's newest thing opens: the course that teaches it while it's new, and the
 * brand's page after that, where someone unfollows.
 */
export function getNewsHref({ isNew, news, slug }: Pick<FollowedBrand, "isNew" | "news" | "slug">) {
  return isNew && news?.courseSlug
    ? getCourseHref({ brandSlug: slug, courseSlug: news.courseSlug })
    : `/b/${slug}`;
}

/** Today's one row from a followed brand. */
export function BrandNews({ brand }: { brand: FollowedBrand }) {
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
          {brand.news && <ListRowDescription>{brand.news.title}</ListRowDescription>}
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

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

function NewMark() {
  const t = useExtracted();

  return (
    <ListRowTrailing>
      <span className="bg-success size-2 rounded-full">
        <span className="sr-only">
          {t({
            description:
              "Read by screen readers for the dot beside a brand with something the person hasn't opened yet.",
            message: "New",
          })}
        </span>
      </span>
    </ListRowTrailing>
  );
}

/**
 * A followed brand with its newest thing. The course that teaches it opens only while it's new, so
 * the brand's page, where someone unfollows, stays in reach.
 */
export function FollowedBrandRow({ brand }: { brand: FollowedBrand }) {
  const courseSlug = brand.isNew ? brand.news?.courseSlug : null;

  return (
    <ListRowLink
      href={courseSlug ? getCourseHref({ brandSlug: brand.slug, courseSlug }) : `/b/${brand.slug}`}
      onClick={() => {
        if (brand.isNew) {
          sendNewsSeen(brand.id);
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
      {brand.isNew && <NewMark />}
    </ListRowLink>
  );
}

/** Today's one row from a followed brand. */
export function BrandNews({ brand }: { brand: FollowedBrand }) {
  return (
    <ListGroup data-slot="brand-news">
      <FollowedBrandRow brand={brand} />
    </ListGroup>
  );
}

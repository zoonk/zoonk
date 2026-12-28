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
import { BrandMark } from "./brand-mark";
import { NewMark, getNewsHref } from "./brand-newness";
import { sendNewsSeen } from "./follow-request";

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

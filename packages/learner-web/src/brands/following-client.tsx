"use client";

import { type FollowableBrand, type FollowedBrand } from "@zoonk/core/brands/directory/contract";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLinkWithAction,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { buttonVariants } from "@zoonk/ui/components/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@zoonk/ui/components/input-group";
import { normalizeString } from "@zoonk/utils/string";
import { SearchIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useDeferredValue, useState } from "react";
import { Link } from "../i18n/navigation";
import { BrandMark } from "./brand-mark";
import { FollowedBrandRow } from "./brand-row";
import { FollowButton } from "./follow-button";

const FOLLOWING_TITLE_ID = "brands-following";
const MORE_TITLE_ID = "brands-more";

function MoreBrandRow({ brand }: { brand: FollowableBrand }) {
  const t = useExtracted();
  const line = brand.kind === "zoonk" ? t("Made by Zoonk") : brand.line;

  return (
    <ListRowLinkWithAction
      action={<FollowButton brand={brand} needsAgreement={brand.needsAgreement} />}
      href={`/b/${brand.slug}`}
    >
      <ListRowLeading>
        <BrandMark brand={brand} />
      </ListRowLeading>
      <ListRowContent className="py-2">
        <ListRowTitle>{brand.name}</ListRowTitle>
        {line && <ListRowDescription>{line}</ListRowDescription>}
      </ListRowContent>
    </ListRowLinkWithAction>
  );
}

function NoBrand({ query }: { query: string }) {
  const t = useExtracted();

  return (
    <div className="flex flex-col items-start gap-4" role="status">
      <p className="text-sm">
        {query
          ? t({
              description:
                "Shown when no brand on the list matches what the visitor typed in its search. {query} is what they typed.",
              message: "“{query}” isn’t here yet.",
              values: { query },
            })
          : t("No brands here yet.")}
      </p>
      <Link className={buttonVariants({ variant: "outline" })} href="/start">
        {t("Start a goal")}
      </Link>
    </div>
  );
}

/**
 * The brands someone follows, then more to follow. A brand followed here stays on its row until the
 * page is opened again, so nothing moves under the press.
 */
export function FollowingClient({
  following,
  matches,
  more,
}: {
  following: readonly FollowedBrand[];
  /** The words a search finds each brand by, its products' names included. */
  matches: Readonly<Record<string, string>>;
  more: readonly FollowableBrand[];
}) {
  const t = useExtracted();
  const [typed, setTyped] = useState("");
  const query = useDeferredValue(typed).trim();
  const words = normalizeString(query);
  const isShown = ({ id }: { id: string }) => !words || (matches[id] ?? "").includes(words);
  const shownFollowing = following.filter((brand) => isShown(brand));
  const shownMore = more.filter((brand) => isShown(brand));
  const isEmpty = following.length + more.length === 0;

  return (
    <>
      {!isEmpty && (
        <InputGroup>
          <InputGroupAddon>
            <SearchIcon aria-hidden="true" />
          </InputGroupAddon>
          <InputGroupInput
            aria-label={t("Search brands")}
            autoComplete="off"
            enterKeyHint="search"
            onChange={(event) => setTyped(event.target.value)}
            placeholder={t("Search brands")}
            type="search"
            value={typed}
          />
        </InputGroup>
      )}

      {shownFollowing.length > 0 && (
        <PageSection aria-labelledby={FOLLOWING_TITLE_ID} className="gap-1">
          <PageSectionTitle id={FOLLOWING_TITLE_ID}>
            {t({
              description: "Over the list of brands the person follows.",
              message: "Following",
            })}
          </PageSectionTitle>
          <ListGroup>
            {shownFollowing.map((brand) => (
              <FollowedBrandRow brand={brand} key={brand.id} />
            ))}
          </ListGroup>
        </PageSection>
      )}

      {shownMore.length > 0 && (
        <PageSection aria-labelledby={MORE_TITLE_ID} className="gap-1">
          <PageSectionTitle id={MORE_TITLE_ID}>
            {following.length > 0
              ? t({
                  description:
                    "Over the brands the person doesn't follow yet, under the ones they do.",
                  message: "More to follow",
                })
              : t({
                  description: "Over the list of brands when the person follows none yet.",
                  message: "Brands to follow",
                })}
          </PageSectionTitle>
          <ListGroup>
            {shownMore.map((brand) => (
              <MoreBrandRow brand={brand} key={brand.id} />
            ))}
          </ListGroup>
        </PageSection>
      )}

      {shownFollowing.length + shownMore.length === 0 && <NoBrand query={query} />}
    </>
  );
}
